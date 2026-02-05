from flask import Flask, render_template, request, jsonify
import webbrowser
import sqlite3
import pandas as pd
import numpy as np
import time
from dotenv import load_dotenv
import os

# Initialize Flask app
app = Flask(__name__)

load_dotenv()

db_password = os.getenv("DB_PASSWORD")
api_key = os.getenv("API_KEY")

# =============================================================================
# CACHING
# =============================================================================

_player_cache = {}
CACHE_TTL = 300  # 5 minutes


def get_cached_player_data(db_file):
    """
    Return cached data if fresh, otherwise recalculate.
    Significantly improves performance by avoiding expensive percentile
    calculations on every request.
    """
    global _player_cache
    now = time.time()

    cache_key = db_file
    if (cache_key in _player_cache and
        now - _player_cache[cache_key]['timestamp'] < CACHE_TTL):
        return _player_cache[cache_key]['data'], _player_cache[cache_key]['summary']

    # Recalculate
    df, summary = prepare_player_data(db_file)
    _player_cache[cache_key] = {
        'data': df,
        'summary': summary,
        'timestamp': now
    }

    return df, summary

# =============================================================================
# DATA LOADING
# =============================================================================

def get_all_players_combined(db_file):
    """
    Load all players from all team tables into a single DataFrame.
    Adds Team column derived from table name.
    """
    conn = sqlite3.connect(db_file)
    cursor = conn.cursor()

    # Get all table names (excluding sqlite internal tables)
    cursor.execute("""
        SELECT name FROM sqlite_master
        WHERE type='table' AND name NOT LIKE 'sqlite_%';
    """)
    tables = [row[0] for row in cursor.fetchall()]

    all_players = []
    for table in tables:
        try:
            df = pd.read_sql_query(f'SELECT * FROM "{table}"', conn)
            # Convert table name to display name (e.g., "georgia_tech" -> "Georgia Tech")
            team_name = table.replace('_', ' ').title()
            df['Team'] = team_name
            all_players.append(df)
        except Exception:
            continue

    conn.close()

    if all_players:
        return pd.concat(all_players, ignore_index=True)
    return pd.DataFrame()


# =============================================================================
# CALCULATED STATISTICS
# =============================================================================

def calculate_derived_stats(df):
    """
    Calculate all derived statistics for talent discovery.
    """
    # Standardize column names
    column_mapping = {
        '#': 'Jersey',
        'position': 'Pos',
        'Player': 'Name',
        'FO-W': 'FOW',
        'FO-L': 'FOL'
    }
    df = df.rename(columns={k: v for k, v in column_mapping.items() if k in df.columns})

    # Ensure numeric columns
    numeric_cols = ['GP', 'G', 'A', 'SH', 'GB', 'FOW', 'FOL']
    for col in numeric_cols:
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors='coerce').fillna(0).astype(int)

    # Points (Goals + Assists)
    df['P'] = df['G'] + df['A']

    # Per-Game Stats (avoid division by zero)
    gp_safe = df['GP'].replace(0, 1)
    df['PPG'] = (df['P'] / gp_safe).round(2)
    df['GPG'] = (df['G'] / gp_safe).round(2)
    df['APG'] = (df['A'] / gp_safe).round(2)
    df['GBPG'] = (df['GB'] / gp_safe).round(2)

    # Faceoff Stats
    df['FO_Total'] = df['FOW'] + df['FOL']
    fo_total_safe = df['FO_Total'].replace(0, 1)
    df['FO_Pct'] = ((df['FOW'] / fo_total_safe) * 100).round(1)
    # Set FO% to None for non-FO players (less than 10 attempts)
    df.loc[df['FO_Total'] < 10, 'FO_Pct'] = None

    return df


# =============================================================================
# PERCENTILE RANKINGS
# =============================================================================

def calculate_percentiles(df):
    """
    Calculate league-wide and position-specific percentiles.
    """
    MIN_GP = 5

    # Initialize percentile columns
    percentile_stats = ['PPG', 'GPG', 'APG', 'GBPG', 'P', 'G', 'A', 'GB']
    for stat in percentile_stats:
        df[f'{stat}_Pctl'] = None
        df[f'{stat}_PosPctl'] = None
    df['FO_Pct_Pctl'] = None

    # Get qualified players
    qualified_mask = df['GP'] >= MIN_GP

    # League-wide percentiles
    for stat in percentile_stats:
        if stat in df.columns:
            qualified_values = df.loc[qualified_mask, stat].dropna()
            if len(qualified_values) > 0:
                for idx in df[qualified_mask].index:
                    val = df.loc[idx, stat]
                    if pd.notna(val):
                        # Calculate percentile rank
                        pctl = (qualified_values < val).sum() / len(qualified_values) * 100
                        df.loc[idx, f'{stat}_Pctl'] = round(pctl, 1)

    # Position-specific percentiles
    position_groups = {
        'A': ['A'],
        'M': ['M'],
        'D': ['D'],
        'DM': ['DM'],
        'LSM': ['LSM'],
        'FOS': ['FOS']
    }

    for stat in percentile_stats:
        if stat in df.columns:
            for pos_name, positions in position_groups.items():
                pos_mask = qualified_mask & df['Pos'].isin(positions)
                pos_values = df.loc[pos_mask, stat].dropna()

                if len(pos_values) > 0:
                    for idx in df[pos_mask].index:
                        val = df.loc[idx, stat]
                        if pd.notna(val):
                            pctl = (pos_values < val).sum() / len(pos_values) * 100
                            df.loc[idx, f'{stat}_PosPctl'] = round(pctl, 1)

    # FO% percentile (only for FOS players with enough attempts)
    fo_mask = qualified_mask & (df['Pos'] == 'FOS') & (df['FO_Total'] >= 50)
    fo_values = df.loc[fo_mask, 'FO_Pct'].dropna()
    if len(fo_values) > 0:
        for idx in df[fo_mask].index:
            val = df.loc[idx, 'FO_Pct']
            if pd.notna(val):
                pctl = (fo_values < val).sum() / len(fo_values) * 100
                df.loc[idx, 'FO_Pct_Pctl'] = round(pctl, 1)

    return df


# =============================================================================
# D1 PROSPECT SCORE
# =============================================================================

def calculate_d1_prospect_score(df):
    """
    Calculate D1 Prospect Score (0-100 scale).
    Formula: Score = (Production_Score * 0.90) + (Hustle_Score * 0.10)
    """
    MIN_GP = 5

    df['D1_Score'] = None
    df['D1_Tier'] = None

    qualified_mask = df['GP'] >= MIN_GP

    # Position-specific weights
    position_configs = {
        'A': {  # Attackmen - scoring is primary
            'ppg_weight': 0.50,
            'gpg_weight': 0.30,
            'apg_weight': 0.20,
            'hustle_multiplier': 0.8
        },
        'M': {  # Midfielders - balanced
            'ppg_weight': 0.40,
            'gpg_weight': 0.25,
            'apg_weight': 0.20,
            'two_way_bonus': 0.15,
            'hustle_multiplier': 1.2
        },
        'DM': {  # Defensive Midfielders
            'ppg_weight': 0.25,
            'gpg_weight': 0.15,
            'apg_weight': 0.15,
            'two_way_bonus': 0.45,
            'hustle_multiplier': 1.5
        },
        'LSM': {  # Long Stick Middies
            'ppg_weight': 0.20,
            'gpg_weight': 0.10,
            'apg_weight': 0.15,
            'two_way_bonus': 0.55,
            'hustle_multiplier': 1.6
        },
        'D': {  # Defensemen - GBs are production
            'ppg_weight': 0.15,
            'gpg_weight': 0.05,
            'apg_weight': 0.10,
            'gb_as_production': 0.70,
            'hustle_multiplier': 2.0
        },
        'FOS': {  # Faceoff Specialists
            'fo_weight': 0.70,
            'ppg_weight': 0.10,
            'gb_weight': 0.20,
            'hustle_multiplier': 1.5
        }
    }

    for idx in df[qualified_mask].index:
        pos = df.loc[idx, 'Pos']
        config = position_configs.get(pos, position_configs['M'])  # Default to midfield

        # Get percentiles (use position-specific if available, else league-wide)
        ppg_pctl = df.loc[idx, 'PPG_PosPctl'] or df.loc[idx, 'PPG_Pctl'] or 50
        gpg_pctl = df.loc[idx, 'GPG_PosPctl'] or df.loc[idx, 'GPG_Pctl'] or 50
        apg_pctl = df.loc[idx, 'APG_PosPctl'] or df.loc[idx, 'APG_Pctl'] or 50
        gbpg_pctl = df.loc[idx, 'GBPG_PosPctl'] or df.loc[idx, 'GBPG_Pctl'] or 50

        # Calculate Production Score (0-100)
        if pos == 'FOS':
            fo_pctl = df.loc[idx, 'FO_Pct_Pctl'] or 50
            production_score = (
                fo_pctl * config.get('fo_weight', 0.70) +
                ppg_pctl * config.get('ppg_weight', 0.10) +
                gbpg_pctl * config.get('gb_weight', 0.20)
            )
        elif pos == 'D':
            # Defenders: GBs count as production
            production_score = (
                ppg_pctl * config.get('ppg_weight', 0.15) +
                gpg_pctl * config.get('gpg_weight', 0.05) +
                apg_pctl * config.get('apg_weight', 0.10) +
                gbpg_pctl * config.get('gb_as_production', 0.70)
            )
        else:
            production_score = (
                ppg_pctl * config.get('ppg_weight', 0.40) +
                gpg_pctl * config.get('gpg_weight', 0.25) +
                apg_pctl * config.get('apg_weight', 0.20)
            )
            # Two-way bonus for midfielders
            if 'two_way_bonus' in config and ppg_pctl >= 50 and gbpg_pctl >= 50:
                production_score += config['two_way_bonus'] * min(ppg_pctl, gbpg_pctl)

        # Calculate Hustle Score (0-100)
        hustle_score = min(100, gbpg_pctl * config.get('hustle_multiplier', 1.0))

        # Final D1 Score: 90% Production + 10% Hustle
        d1_score = (production_score * 0.90) + (hustle_score * 0.10)
        d1_score = round(min(100, max(0, d1_score)), 1)

        df.loc[idx, 'D1_Score'] = d1_score

        # Assign Tier
        if d1_score >= 85:
            tier = 'Elite'
        elif d1_score >= 70:
            tier = 'High Prospect'
        elif d1_score >= 55:
            tier = 'Prospect'
        elif d1_score >= 40:
            tier = 'Developmental'
        else:
            tier = 'Depth'

        df.loc[idx, 'D1_Tier'] = tier

    return df


# =============================================================================
# DATA PIPELINE
# =============================================================================

def prepare_player_data(db_file):
    """Full pipeline to prepare player data for display."""
    df = get_all_players_combined(db_file)

    if df.empty:
        return df, {}

    df = calculate_derived_stats(df)
    df = calculate_percentiles(df)
    df = calculate_d1_prospect_score(df)

    # Sort by D1 Score descending by default
    df = df.sort_values('D1_Score', ascending=False, na_position='last')

    # Calculate summary stats
    summary = {
        'total_players': len(df),
        'total_teams': df['Team'].nunique(),
        'elite_count': len(df[df['D1_Tier'] == 'Elite']),
        'high_prospect_count': len(df[df['D1_Tier'] == 'High Prospect']),
        'qualified_players': len(df[df['GP'] >= 5])
    }

    # Select columns for display (ordered)
    display_cols = [
        'Name', 'Team', 'Pos', 'GP',
        'D1_Score', 'D1_Tier',
        'P', 'G', 'A', 'PPG', 'GPG', 'APG',
        'GB', 'GBPG',
        'FOW', 'FOL', 'FO_Pct',
        'PPG_Pctl', 'GPG_Pctl', 'APG_Pctl', 'GBPG_Pctl',
        'PPG_PosPctl', 'GPG_PosPctl', 'APG_PosPctl', 'GBPG_PosPctl',
        'FO_Pct_Pctl',
        'profile_url'
    ]

    available_cols = [c for c in display_cols if c in df.columns]

    return df[available_cols], summary


# =============================================================================
# ROUTES
# =============================================================================

@app.route('/')
@app.route('/home')
def home():
    return scouting()


@app.route('/scouting')
def scouting():
    league = request.args.get('league', 'mcla').lower()
    db_files = {
        'mcla': 'data/player_stats.sqlite3',
        'd2': 'data/player_stats_d2.sqlite3',
        'd3': 'data/player_stats_d3.sqlite3'
    }
    db_file = db_files.get(league)
    if not db_file:
        return f"Error: Unsupported league '{league}'. Supported leagues are mcla, d2, d3."

    try:
        # Use cached data to avoid expensive recalculation
        df, summary = get_cached_player_data(db_file)

        if df.empty:
            return render_template('scouting.html', players=[], league=league, summary={})

        players = df.to_dict(orient='records')

        return render_template(
            'scouting.html',
            players=players,
            league=league,
            summary=summary
        )
    except Exception as e:
        import traceback
        traceback.print_exc()
        return f"Error loading scouting data for league '{league}': {e}"


@app.route('/api/teams')
def get_teams():
    league = request.args.get('league', 'mcla').lower()
    db_files = {
        'mcla': 'data/player_stats.sqlite3',
    }
    db_file = db_files.get(league)
    if not db_file:
        return jsonify({"error": f"Unsupported league '{league}'"}), 400

    try:
        df = get_all_players_combined(db_file)
        teams = sorted(df['Team'].unique().tolist())
        return jsonify({"teams": teams})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/leaderboard/<category>')
def get_leaderboard(category):
    """API endpoint for leaderboard data."""
    db_file = 'data/player_stats.sqlite3'

    try:
        # Use cached data to avoid expensive recalculation
        df, _ = get_cached_player_data(db_file)

        if df.empty:
            return jsonify({'leaderboard': []})

        limit = request.args.get('limit', 10, type=int)
        position = request.args.get('position', None)

        # Filter by position if specified
        if position and position != 'all':
            df = df[df['Pos'] == position]

        # Filter to qualified players only
        df = df[df['D1_Score'].notna()]

        leaderboard_configs = {
            'top_prospects': {
                'sort': 'D1_Score',
                'filter': None
            },
            'top_scorers': {
                'sort': 'PPG',
                'filter': lambda d: d[d['Pos'].isin(['A', 'M'])]
            },
            'playmakers': {
                'sort': 'APG',
                'filter': lambda d: d[d['A'] >= 10]
            },
            'two_way': {
                'sort': 'D1_Score',
                'filter': lambda d: d[d['Pos'].isin(['M', 'DM', 'LSM'])]
            },
            'faceoff': {
                'sort': 'FO_Pct',
                'filter': lambda d: d[(d['Pos'] == 'FOS') & (d['FO_Pct'].notna())]
            },
            'ground_ball_leaders': {
                'sort': 'GBPG',
                'filter': None
            },
            'hidden_gems': {
                'sort': 'D1_Score',
                'filter': lambda d: d[d['D1_Score'] >= 60]
            }
        }

        config = leaderboard_configs.get(category, leaderboard_configs['top_prospects'])

        # Apply filter if exists
        if config['filter']:
            df = config['filter'](df)

        # Sort and limit
        df = df.nlargest(limit, config['sort'])

        # Select columns for response
        result_cols = ['Name', 'Team', 'Pos', 'D1_Score', 'D1_Tier', 'PPG', 'GPG', 'APG', 'GBPG', 'FO_Pct']
        available_result_cols = [c for c in result_cols if c in df.columns]

        result = df[available_result_cols].to_dict(orient='records')

        return jsonify({'leaderboard': result})

    except Exception as e:
        import traceback
        traceback.print_exc()
        return jsonify({'error': str(e)}), 500


@app.route('/contact')
def contact():
    try:
        return render_template('contact.html')
    except Exception as e:
        return f"Error loading template: {e}"


def check_db_tables():
    try:
        conn = sqlite3.connect('data/player_stats.sqlite3')
        cursor = conn.cursor()
        cursor.execute("SELECT name FROM sqlite_master WHERE type='table';")
        tables = cursor.fetchall()
        print(f"Database contains {len(tables)} team tables")
        conn.close()
    except Exception as e:
        print(f"Error accessing database: {e}")


# Run the app
if __name__ == "__main__":
    url = "http://127.0.0.1:4000/home"
    print(f"Starting server at {url}")
    try:
        webbrowser.open(url)
    except:
        print("Could not open browser automatically.")
    check_db_tables()
    app.run(host='127.0.0.1', port=4000, debug=True)
