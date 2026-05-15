import requests
from bs4 import BeautifulSoup
import pandas as pd
from urllib.parse import urljoin
from db import engine
from sqlalchemy import text
from datetime import date
import re


def safe_int(value):
    if pd.isna(value) or value == "" or value is None:
        return 0
    return int(value)


def get_player_stats(url):
    m = re.search(r"/teams/([^/]+)/", url)
    team = m.group(1).replace("_", " ").title() if m else url

    res = requests.get(url, timeout=10)
    res.raise_for_status()

    soup = BeautifulSoup(res.text, "html.parser")
    tables = soup.find_all("table")

    if len(tables) < 2:
        raise RuntimeError(f"Expected at least 2 tables at {url}")

    combined = []

    # Field player stats table
    for tbl in [tables[-2]]:
        theads = tbl.find_all("thead")

        if theads and len(theads[0].find_all("tr")) > 1:
            header_trs = theads[0].find_all("tr")
            raw = [th.text.strip() for th in header_trs[1].find_all("th")]
        else:
            raw = [th.text.strip() for th in tbl.find_all("th")]

        seen = {}
        headers = []

        for h in raw:
            key = h if h not in seen else f"{h}_{seen[h]}"
            seen[h] = seen.get(h, 0) + 1
            headers.append(key)

        headers.append("profile_url")

        for tr in tbl.find_all("tr")[1:]:
            tds = tr.find_all("td")

            if not tds:
                continue

            row = [td.text.strip() for td in tds]

            link = tds[1].find("a", href=True) if len(tds) > 1 else None
            href = link["href"] if link else ""

            row.append(urljoin(url, href))

            rec = {hdr: val for hdr, val in zip(headers, row)}
            rec["team"] = team

            player_key = next((k for k in rec.keys() if "player" in k.lower()), None)

            if player_key:
                full = rec[player_key]
                parts = full.split(" ", 1)

                if len(parts) == 2:
                    rec["position"] = parts[0]
                    rec[player_key] = parts[1]
                else:
                    rec["position"] = ""
            else:
                rec["position"] = ""

            combined.append(rec)

    df = pd.DataFrame(combined)

    for col in ["GP", "G", "A", "PO", "SH", "GB", "PN", "CTO", "FO-W", "FO-L", "GA", "S", "S%"]:
        if col in df:
            df[col] = pd.to_numeric(df[col], errors="coerce").astype("Int64")

    if "position" in df.columns:
        pos_series = df.pop("position")
        df.insert(1, "position", pos_series)

    if df.empty:
        return None

    return df


def main():
    teams = [
            # American Lacrosse Confrence
            "https://mcla.us/teams/liberty/2025/stats",
            "https://mcla.us/teams/west_virginia/2025/stats",
            "https://mcla.us/teams/temple/2025/stats",
            "https://mcla.us/teams/james-madison/2025/stats",
            "https://mcla.us/teams/kentucky/2025/stats",
            "https://mcla.us/teams/pittsburgh/2025/stats",
            "https://mcla.us/teams/north-carolina/2025/stats",
            "https://mcla.us/teams/nc-state/2025/stats",
            "https://mcla.us/teams/clemson/2025/stats",
            "https://mcla.us/teams/high_point/2025/stats",
            "https://mcla.us/teams/virginia_tech/2025/stats",
            "https://mcla.us/teams/tennessee/2025/stats",
            "https://mcla.us/teams/davidson-college/2025/stats",
            "https://mcla.us/teams/william-mary/2025/stats",
            "https://mcla.us/teams/elon/2025/stats",
            "https://mcla.us/teams/wake_forest/2025/stats",
            "https://mcla.us/teams/appalachian-state/2025/stats",
            "https://mcla.us/teams/unc-charlotte/2025/stats",
            "https://mcla.us/teams/charleston/2025/stats",
            "https://mcla.us/teams/east-carolina/2025/stats",
            "https://mcla.us/teams/coastal-carolina/2025/stats",
            "https://mcla.us/teams/citadel/2025/stats",
            "https://mcla.us/teams/university-of-north-carolina-wilmington/2025/stats",

            # Continental Lacrosse Conference
            "https://mcla.us/teams/northeastern/2025/stats",
            "https://mcla.us/teams/connecticut/2025/stats",
            "https://mcla.us/teams/boston_college/2025/stats",
            "https://mcla.us/teams/new-hampshire/2025/stats",
            "https://mcla.us/teams/syracuse-university/2025/stats",
            "https://mcla.us/teams/buffalo/2025/stats",
            "https://mcla.us/teams/central-conn-state/2025/stats",
            "https://mcla.us/teams/stonehill/2025/stats",
            "https://mcla.us/teams/bridgewater_state/2025/stats",
            "https://mcla.us/teams/maine/2025/stats",
            "https://mcla.us/teams/rhode-island/2025/stats",
            "https://mcla.us/teams/southern-conn-state/2025/stats",
            "https://mcla.us/teams/umass-dartmouth/2025/stats",
            "https://mcla.us/teams/fitchburg_state/2025/stats",
            "https://mcla.us/teams/westfield-state/2025/stats",
            "https://mcla.us/teams/framingham-state/2025/stats",
            "https://mcla.us/teams/worcester-polytechnic-institute/2025/stats",
            "https://mcla.us/teams/worcester-state/2025/stats",

            # Lone Star Alliance
            "https://mcla.us/teams/kansas/2025/stats",
            "https://mcla.us/teams/baylor/2025/stats",
            "https://mcla.us/teams/ole-miss/2025/stats",
            "https://mcla.us/teams/oklahoma/2025/stats",
            "https://mcla.us/teams/missouri/2025/stats",
            "https://mcla.us/teams/texas_christian/2025/stats",
            "https://mcla.us/teams/texas/2025/stats",
            "https://mcla.us/teams/southern-methodist/2025/stats",
            "https://mcla.us/teams/kansas/2025/stats",
            "https://mcla.us/teams/lsu/2025/stats",
            "https://mcla.us/teams/texas-a-m/2025/stats",
            "https://mcla.us/teams/ut-san-antonio/2025/stats",
            "https://mcla.us/teams/sam_houston/2025/stats",
            "https://mcla.us/teams/tulane/2025/stats",
            "https://mcla.us/teams/rice/2025/stats",
            "https://mcla.us/teams/east-texas-baptist/2025/stats",
            "https://mcla.us/teams/north_texas/2025/stats",
            "https://mcla.us/teams/dallas-baptist/2025/stats",
            "https://mcla.us/teams/texas-state/2025/stats",
            "https://mcla.us/teams/arkansas/2025/stats",
            "https://mcla.us/teams/drury/2025/stats",
            "https://mcla.us/teams/washington-mo/2025/stats",
            "https://mcla.us/teams/missouri-state/2025/stats",
            "https://mcla.us/teams/creighton/2025/stats",
            "https://mcla.us/teams/oklahoma-state/2025/stats",
            "https://mcla.us/teams/texas-tech-university/2025/stats",
            "https://mcla.us/teams/saint-louis/2025/stats",
            "https://mcla.us/teams/louisiana-tech-university/2025/stats",
            "https://mcla.us/teams/louisiana/2025/stats",
            "https://mcla.us/teams/tarleton-state/2025/stats",
            "https://mcla.us/teams/houston/2025/stats",

            # Pacific Northwest Collegiate Lacrosse League
            "https://mcla.us/teams/simon-fraser/2025/stats",
            "https://mcla.us/teams/oregon-state/2025/stats",
            "https://mcla.us/teams/washington-state/2025/stats",
            "https://mcla.us/teams/oregon/2025/stats",
            "https://mcla.us/teams/boise_state/2025/stats",
            "https://mcla.us/teams/washington/2025/stats",
            "https://mcla.us/teams/montana/2025/stats",
            "https://mcla.us/teams/western-oregon/2025/stats",
            "https://mcla.us/teams/western-washington/2025/stats",
            "https://mcla.us/teams/central_washington/2025/stats",
            "https://mcla.us/teams/puget_sound/2025/stats",
            "https://mcla.us/teams/pacific-lutheran/2025/stats",
            "https://mcla.us/teams/northwest-nazarene/2025/stats",
            "https://mcla.us/teams/college-of-idaho/2025/stats",
            "https://mcla.us/teams/university-of-idaho/2025/stats",

            # Rocky Mountain Lacrosse Confrence
            "https://mcla.us/teams/utah/2025/stats",
            "https://mcla.us/teams/utah-valley/2025/stats",
            "https://mcla.us/teams/brigham-young/2025/stats",
            "https://mcla.us/teams/colorado/2025/stats",
            "https://mcla.us/teams/utah-tech/2025/stats",
            "https://mcla.us/teams/colorado-state/2025/stats",
            "https://mcla.us/teams/air-force-academy/2025/stats",
            "https://mcla.us/teams/colorado-school-of-mines/2025/stats",
            "https://mcla.us/teams/denver/2025/stats",
            "https://mcla.us/teams/msu-denver/2025/stats",
            "https://mcla.us/teams/wyoming/2025/stats",
            "https://mcla.us/teams/montana-state/2025/stats",
            "https://mcla.us/teams/southern-utah/2025/stats",
            "https://mcla.us/teams/utah-state/2025/stats",
            "https://mcla.us/teams/northern_colorado/2025/stats",
            "https://mcla.us/teams/western-colorado/2025/stats",
            "https://mcla.us/teams/fort-lewis/2025/stats",
            "https://mcla.us/teams/university-of-new-mexico/2025/schedule",

            # Southeastern Lacrosse Confrence
            "https://mcla.us/teams/south-florida/2025/stats",
            "https://mcla.us/teams/florida/2025/stats",
            "https://mcla.us/teams/florida_state/2025/stats",
            "https://mcla.us/teams/central_florida/2025/stats",
            "https://mcla.us/teams/auburn/2025/stats",
            "https://mcla.us/teams/south-carolina/2025/stats",
            "https://mcla.us/teams/alabama/2025/stats",
            "https://mcla.us/teams/georgia-tech/2025/stats",
            "https://mcla.us/teams/georgia/2025/stats",
            "https://mcla.us/teams/middle_tennessee/2025/stats",
            "https://mcla.us/teams/vanderbilt/2025/stats",
            "https://mcla.us/teams/kennesaw_state/2025/stats",
            "https://mcla.us/teams/north_florida/2025/stats",
            "https://mcla.us/teams/georgia_southern/2025/stats",
            "https://mcla.us/teams/tampa/2025/stats",
            "https://mcla.us/teams/miami/2025/stats",
            "https://mcla.us/teams/florida-atlantic/2025/stats",
            "https://mcla.us/teams/florida-gulf-coast/2025/stats",

            # Southwestern Lacrosse Confrence
            "https://mcla.us/teams/grand-canyon/2025/stats",
            "https://mcla.us/teams/arizona-state/2025/stats",
            "https://mcla.us/teams/san_diego_state/2025/stats",
            "https://mcla.us/teams/arizona/2025/stats",
            "https://mcla.us/teams/chapman/2025/stats",
            "https://mcla.us/teams/usc/2025/stats",
            "https://mcla.us/teams/ucla/2025/stats",
            "https://mcla.us/teams/arizona-christian/2025/stats",
            "https://mcla.us/teams/san_diego/2025/stats",
            "https://mcla.us/teams/northern-arizona/2025/stats",
            "https://mcla.us/teams/whittier-college/2025/stats",
            "https://mcla.us/teams/california_san_diego/2025/stats",
            "https://mcla.us/teams/cal-state-san-marcos/2025/stats",
            "https://mcla.us/teams/loyola-marymount/2025/stats",
            "https://mcla.us/teams/california-irvine/2025/stats",
            "https://mcla.us/teams/claremont/2025/stats",
            "https://mcla.us/teams/cal-state-fullerton/2025/stats",
            "https://mcla.us/teams/uc-riverside/2025/stats",
            "https://mcla.us/teams/long-beach-state/2025/stats",
            "https://mcla.us/teams/moorpark/2025/stats",
            "https://mcla.us/teams/santa-barbara-cc/2025/stats",
            "https://mcla.us/teams/biola/2025/stats",

            # Upper Midwest Lacrosse Confrence
            "https://mcla.us/teams/western_michigan/2025/stats",
            "https://mcla.us/teams/miami-ohio/2025/stats",
            "https://mcla.us/teams/michigan-state/2025/stats",
            "https://mcla.us/teams/indiana/2025/stats",
            "https://mcla.us/teams/purdue/2025/stats",
            "https://mcla.us/teams/minnesota/2025/stats",
            "https://mcla.us/teams/iowa_state/2025/stats",
            "https://mcla.us/teams/nebraska/2025/stats",
            "https://mcla.us/teams/university-of-illinois/2025/stats",
            "https://mcla.us/teams/grand_valley/2025/stats",
            "https://mcla.us/teams/dayton/2025/stats",
            "https://mcla.us/teams/central_michigan/2025/stats",
            "https://mcla.us/teams/st-thomas/2025/stats",
            "https://mcla.us/teams/minn-duluth/2025/stats",
            "https://mcla.us/teams/north_dakota_state/2025/stats",
            "https://mcla.us/teams/st_johns/2025/stats",

            # Western Collegiate Lacrosse League
            "https://mcla.us/teams/uc-santa-barbara/2025/stats",
            "https://mcla.us/teams/sonoma-state/2025/stats",
            "https://mcla.us/teams/nevada/2025/stats",
            "https://mcla.us/teams/california/2025/stats",
            "https://mcla.us/teams/cal-poly/2025/stats",
            "https://mcla.us/teams/santa_clara/2025/stats",
            "https://mcla.us/teams/stanford/2025/stats",
            "https://mcla.us/teams/san-jose-state/2025/stats",
            "https://mcla.us/teams/saint-mary-s/2025/stats",
            "https://mcla.us/teams/cal-state-monterey-bay/2025/stats",
            "https://mcla.us/teams/southern-oregon/2025/stats",
            "https://mcla.us/teams/uc-santa-cruz/2025/stats",
            "https://mcla.us/teams/california-davis/2025/stats",
            "https://mcla.us/teams/chico_state/2025/stats",
            "https://mcla.us/teams/cal-poly-humboldt/2025/stats"
        ]

    failed_teams = []
    snapshot_date = date.today()

    for url in teams:
        print(f"→ scraping {url}")

        try:
            df = get_player_stats(url)

            if df is None or df.empty:
                raise ValueError("No data scraped")

            team_name = df["team"].iat[0]
            team_slug = re.search(r"/teams/([^/]+)/", url).group(1)
            season = int(re.search(r"/(\d{4})/stats", url).group(1))

            with engine.begin() as conn:
                conn.execute(
                    text("""
                        INSERT IGNORE INTO teams (team_name, team_slug)
                        VALUES (:team_name, :team_slug)
                    """),
                    {
                        "team_name": team_name,
                        "team_slug": team_slug,
                    },
                )

                team_id = conn.execute(
                    text("""
                        SELECT id FROM teams
                        WHERE team_slug = :team_slug
                    """),
                    {"team_slug": team_slug},
                ).scalar_one()

                for _, row in df.iterrows():
                    player_col = next((col for col in df.columns if "player" in col.lower()), None)

                    if player_col is None:
                        raise ValueError(f"No player column found. Columns: {df.columns.tolist()}")

                    player_name = row.get(player_col)

                    if not player_name:
                        continue

                    conn.execute(
                        text("""
                            INSERT IGNORE INTO players (
                                player_name,
                                team_id,
                                position,
                                profile_url
                            )
                            VALUES (
                                :player_name,
                                :team_id,
                                :position,
                                :profile_url
                            )
                        """),
                        {
                            "player_name": player_name,
                            "team_id": team_id,
                            "position": row.get("position"),
                            "profile_url": row.get("profile_url"),
                        },
                    )

                    player_id = conn.execute(
                        text("""
                            SELECT id FROM players
                            WHERE player_name = :player_name
                              AND team_id = :team_id
                        """),
                        {
                            "player_name": player_name,
                            "team_id": team_id,
                        },
                    ).scalar_one()

                    conn.execute(
                        text("""
                            INSERT INTO player_snapshots (
                                player_id,
                                season,
                                jersey_number,
                                goals,
                                assists,
                                points,
                                shots,
                                shots_on_goal,
                                ground_balls,
                                penalties,
                                caused_turnovers,
                                faceoff_wins,
                                faceoff_losses,
                                snapshot_date
                            )
                            VALUES (
                                :player_id,
                                :season,
                                :jersey_number,
                                :goals,
                                :assists,
                                :points,
                                :shots,
                                :shots_on_goal,
                                :ground_balls,
                                :penalties,
                                :caused_turnovers,
                                :faceoff_wins,
                                :faceoff_losses,
                                :snapshot_date
                            )
                        """),
                        {
                            "player_id": player_id,
                            "season": season,
                            "jersey_number": row.get("#"),
                            "goals": safe_int(row.get("G")),
                            "assists": safe_int(row.get("A")),
                            "points": safe_int(row.get("PO")),
                            "shots": safe_int(row.get("SH")),
                            "shots_on_goal": 0,
                            "ground_balls": safe_int(row.get("GB")),
                            "penalties": safe_int(row.get("PN")),
                            "caused_turnovers": safe_int(row.get("CTO")),
                            "faceoff_wins": safe_int(row.get("FO-W")),
                            "faceoff_losses": safe_int(row.get("FO-L")),
                            "snapshot_date": snapshot_date,
                        },
                    )

            print(f"  ✓ saved {len(df)} player snapshots for {team_name}")

        except Exception as e:
            print(f"✗ failed {url}: {e}")
            failed_teams.append((url, str(e)))

    if failed_teams:
        print("\n⚠️ Teams that failed:")
        for url, error in failed_teams:
            print(f"- {url}: {error}")
    else:
        print("\n✅ All teams parsed successfully")

    print("✅ All team data saved to TiDB")


if __name__ == "__main__":
    main()