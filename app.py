from flask import Flask, render_template, request
import webbrowser
import sqlite3
import pandas as pd
from flask import jsonify

# Initialize Flask app
app = Flask(__name__)

# Home route
@app.route('/')
@app.route('/home')
def home():
    try:
        return render_template('index.html')
    except Exception as e:
        return f"Error loading template: {e}"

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
        conn = sqlite3.connect(db_file)
        cursor = conn.cursor()
        cursor.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='clemson';")
        table_exists = cursor.fetchone()
        if not table_exists:
            conn.close()
            return f"Error: Table 'clemson' does not exist in the database for league '{league}'."
        df = pd.read_sql_query("SELECT * FROM clemson", conn)
        players = df.to_dict(orient='records')
        conn.close()
        return render_template('scouting.html', players=players, league=league)
    except Exception as e:
        return f"Error loading scouting data for league '{league}': {e}"

@app.route('/api/teams')
def get_teams():
    league = request.args.get('league', 'mcla').lower()
    db_files = {
        'mcla': 'data/player_stats.sqlite3',
        'd2': 'data/player_stats_d2.sqlite3',
        'd3': 'data/player_stats_d3.sqlite3'
    }
    db_file = db_files.get(league)
    if not db_file:
        return jsonify({"error": f"Unsupported league '{league}'"}), 400
    try:
        conn = sqlite3.connect(db_file)
        cursor = conn.cursor()
        cursor.execute("SELECT DISTINCT Team FROM clemson ORDER BY Team;")
        teams = [row[0] for row in cursor.fetchall()]
        conn.close()
        return jsonify({"teams": teams})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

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
        print("Database tables:", tables)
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