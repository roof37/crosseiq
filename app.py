from flask import Flask, render_template, request, jsonify
import webbrowser

from data.calculations import get_cached_player_data
from data.queries import get_all_players_combined, check_db_connection

app = Flask(__name__)


@app.route("/")
@app.route("/home")
def home():
    return scouting()


@app.route("/scouting")
def scouting():
    league = request.args.get("league", "mcla").lower()
    supported_leagues = ["mcla", "d2", "d3"]

    if league not in supported_leagues:
        return f"Error: Unsupported league '{league}'. Supported leagues are mcla, d2, d3."

    try:
        df, summary = get_cached_player_data(league)

        if df.empty:
            return render_template(
                "scouting.html",
                players=[],
                league=league,
                summary={}
            )

        players = df.to_dict(orient="records")

        return render_template(
            "scouting.html",
            players=players,
            league=league,
            summary=summary
        )

    except Exception as e:
        import traceback
        traceback.print_exc()
        return f"Error loading scouting data for league '{league}': {e}"


@app.route("/api/teams")
def get_teams():
    league = request.args.get("league", "mcla").lower()

    try:
        df = get_all_players_combined(league)
        teams = sorted(df["Team"].dropna().unique().tolist())
        return jsonify({"teams": teams})

    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/leaderboard/<category>")
def get_leaderboard(category):
    league = request.args.get("league", "mcla").lower()

    try:
        df, _ = get_cached_player_data(league)

        if df.empty:
            return jsonify({"leaderboard": []})

        limit = request.args.get("limit", 10, type=int)
        position = request.args.get("position")

        if position and position != "all":
            df = df[df["Pos"] == position]

        df = df[df["D1_Score"].notna()]

        leaderboard_configs = {
            "top_prospects": {
                "sort": "D1_Score",
                "filter": None
            },
            "top_scorers": {
                "sort": "PPG",
                "filter": lambda d: d[d["Pos"].isin(["A", "M"])]
            },
            "playmakers": {
                "sort": "APG",
                "filter": lambda d: d[d["A"] >= 10]
            },
            "two_way": {
                "sort": "D1_Score",
                "filter": lambda d: d[d["Pos"].isin(["M", "DM", "LSM"])]
            },
            "faceoff": {
                "sort": "FO_Pct",
                "filter": lambda d: d[(d["Pos"] == "FOS") & (d["FO_Pct"].notna())]
            },
            "ground_ball_leaders": {
                "sort": "GBPG",
                "filter": None
            },
            "hidden_gems": {
                "sort": "D1_Score",
                "filter": lambda d: d[d["D1_Score"] >= 60]
            }
        }

        config = leaderboard_configs.get(category, leaderboard_configs["top_prospects"])

        if config["filter"]:
            df = config["filter"](df)

        df = df.nlargest(limit, config["sort"])

        result_cols = [
            "Name",
            "Team",
            "Pos",
            "D1_Score",
            "D1_Tier",
            "PPG",
            "GPG",
            "APG",
            "GBPG",
            "FO_Pct"
        ]
        available_result_cols = [col for col in result_cols if col in df.columns]
        result = df[available_result_cols].to_dict(orient="records")

        return jsonify({"leaderboard": result})

    except Exception as e:
        import traceback
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500


@app.route("/contact")
def contact():
    try:
        return render_template("contact.html")
    except Exception as e:
        return f"Error loading template: {e}"


if __name__ == "__main__":
    url = "http://127.0.0.1:4000/home"
    print(f"Starting server at {url}")

    try:
        webbrowser.open(url)
    except Exception:
        print("Could not open browser automatically.")

    check_db_connection()
    app.run(host="127.0.0.1", port=4000, debug=True)