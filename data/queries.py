import pandas as pd
from sqlalchemy import text

from data.db import engine


# DATA LOADING
def get_all_players_combined(league="mcla"):
    """
    Load all players from TiDB with their latest snapshots.
    Returns a DataFrame with columns mapped to match the app/calculation layer.
    """
    if league != "mcla":
        return pd.DataFrame()

    query = text("""
        SELECT
            p.player_name AS Name,
            t.team_name AS Team,
            p.position AS Pos,
            p.profile_url,
            ps.jersey_number AS Jersey,
            ps.goals AS G,
            ps.assists AS A,
            ps.points AS P,
            ps.shots AS SH,
            ps.ground_balls AS GB,
            ps.caused_turnovers AS CTO,
            ps.faceoff_wins AS FOW,
            ps.faceoff_losses AS FOL,
            ps.season AS Season,
            ps.snapshot_date
        FROM players p
        JOIN teams t
            ON p.team_id = t.id
        JOIN player_snapshots ps
            ON ps.player_id = p.id
        WHERE ps.season = 2025
        ORDER BY t.team_name, p.player_name
    """)

    with engine.connect() as conn:
        df = pd.read_sql(query, conn)

    if df.empty:
        return df

    # Temporary placeholder until GP is added to the scraper/database schema.
    df["GP"] = 10

    # Ensure points are correct even if the stored points column is missing or stale.
    df["P"] = df["G"].fillna(0) + df["A"].fillna(0)

    return df


def check_db_connection():
    """Check TiDB connection and print table counts."""
    try:
        with engine.connect() as conn:
            teams = conn.execute(text("SELECT COUNT(*) FROM teams")).scalar()
            players = conn.execute(text("SELECT COUNT(*) FROM players")).scalar()
            snapshots = conn.execute(text("SELECT COUNT(*) FROM player_snapshots")).scalar()

        print(f"TiDB connected: {teams} teams, {players} players, {snapshots} snapshots")

    except Exception as e:
        print(f"Error connecting to TiDB: {e}")