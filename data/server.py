from flask import Flask, jsonify
from flask_cors import CORS
from sqlalchemy import text
from db import engine

app = Flask(__name__)
CORS(app)


@app.route("/")
def home():
    return {"status": "CrosseIQ API Running"}


@app.route("/teams")
def get_teams():

    with engine.connect() as conn:

        result = conn.execute(text("""
            SELECT id, team_name, team_slug
            FROM teams
            ORDER BY team_name
        """))

        teams = [
            dict(row._mapping)
            for row in result
        ]

    return jsonify(teams)


@app.route("/leaders/goals")
def goals_leaders():

    with engine.connect() as conn:

        result = conn.execute(text("""
            SELECT
                p.player_name,
                t.team_name,
                ps.goals
            FROM player_snapshots ps
            JOIN players p
                ON ps.player_id = p.id
            JOIN teams t
                ON p.team_id = t.id
            WHERE ps.season = 2025
            ORDER BY ps.goals DESC
            LIMIT 25
        """))

        leaders = [
            dict(row._mapping)
            for row in result
        ]

    return jsonify(leaders)

@app.route("/leaders/assists")
def assists_leaders():

    with engine.connect() as conn:

        result = conn.execute(text("""
            SELECT
                p.player_name,
                t.team_name,
                ps.assists
            FROM player_snapshots ps
            JOIN players p
                ON ps.player_id = p.id
            JOIN teams t
                ON p.team_id = t.id
            WHERE ps.season = 2025
            ORDER BY ps.assists DESC
            LIMIT 25
        """))

        leaders = [
            dict(row._mapping)
            for row in result
        ]

    return jsonify(leaders)


@app.route("/leaders/points")
def points_leaders():

    with engine.connect() as conn:

        result = conn.execute(text("""
            SELECT
                p.player_name,
                t.team_name,
                (ps.goals + ps.assists) AS points
            FROM player_snapshots ps
            JOIN players p
                ON ps.player_id = p.id
            JOIN teams t
                ON p.team_id = t.id
            WHERE ps.season = 2025
            ORDER BY points DESC
            LIMIT 25
        """))

        leaders = [
            dict(row._mapping)
            for row in result
        ]

    return jsonify(leaders)


@app.route("/leaders/groundballs")
def gb_leaders():

    with engine.connect() as conn:

        result = conn.execute(text("""
            SELECT
                p.player_name,
                t.team_name,
                ps.ground_balls
            FROM player_snapshots ps
            JOIN players p
                ON ps.player_id = p.id
            JOIN teams t
                ON p.team_id = t.id
            WHERE ps.season = 2025
            ORDER BY ps.ground_balls DESC
            LIMIT 25
        """))

        leaders = [
            dict(row._mapping)
            for row in result
        ]

    return jsonify(leaders)


@app.route("/leaders/cto")
def cto_leaders():

    with engine.connect() as conn:

        result = conn.execute(text("""
            SELECT
                p.player_name,
                t.team_name,
                ps.caused_turnovers
            FROM player_snapshots ps
            JOIN players p
                ON ps.player_id = p.id
            JOIN teams t
                ON p.team_id = t.id
            WHERE ps.season = 2025
            ORDER BY ps.caused_turnovers DESC
            LIMIT 25
        """))

        leaders = [
            dict(row._mapping)
            for row in result
        ]

    return jsonify(leaders)

if __name__ == "__main__":
    app.run(debug=True)