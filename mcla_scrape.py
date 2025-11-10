import requests
from bs4 import BeautifulSoup
import os
import pandas as pd
from urllib.parse import urljoin
import sqlite3
import re


def get_player_stats(url):
    """
    Scrape both field and goalie Player Stats tables at `url`.
    Return a DataFrame with combined rows and unified columns.
    """
    # derive team name from URL
    m = re.search(r'/teams/([^/]+)/', url)
    team = m.group(1).replace('_', ' ').title() if m else url

    res = requests.get(url, timeout=10)
    res.raise_for_status()
    soup = BeautifulSoup(res.text, 'html.parser')
    tables = soup.find_all('table')
    if len(tables) < 2:
        raise RuntimeError(f"Expected at least 2 tables at {url}")

    combined = []
    # only process the second-to-last table (field players)
    for tbl in [tables[-2]]:
        # use the second header row for actual column names (e.g. "#", "PLAYER", "GP", etc.)
        theads = tbl.find_all('thead')
        if theads and len(theads[0].find_all('tr')) > 1:
            header_trs = theads[0].find_all('tr')
            raw = [th.text.strip() for th in header_trs[1].find_all('th')]
        else:
            # fallback to single header row
            raw = [th.text.strip() for th in tbl.find_all('th')]
        seen = {}
        headers = []
        for h in raw:
            key = h if h not in seen else f"{h}_{seen[h]}"
            seen[h] = seen.get(h, 0) + 1
            headers.append(key)
        headers.append('profile_url')

        for tr in tbl.find_all('tr')[1:]:
            tds = tr.find_all('td')
            if not tds:
                continue
            row = [td.text.strip() for td in tds]
            link = tds[1].find('a', href=True)
            href = link['href'] if link else ''
            row.append(urljoin(url, href))
            rec = {hdr: val for hdr, val in zip(headers, row)}
            rec['team'] = team
            # split position prefix from the player-name column (robust detection)
            player_key = next((k for k in rec.keys() if 'player' in k.lower()), None)
            if player_key:
                full = rec[player_key]
                parts = full.split(' ', 1)
                if len(parts) == 2:
                    rec['position'] = parts[0]
                    rec[player_key] = parts[1]
                else:
                    rec['position'] = ''
            else:
                rec['position'] = ''
            combined.append(rec)

    df = pd.DataFrame(combined)
    # convert stat columns to nullable ints
    for col in ['GP','G','A','PO','SH','GB','PN','CTO','FO-W','FO-L','GA','S','S%']:
        if col in df:
            df[col] = pd.to_numeric(df[col], errors='coerce').astype('Int64')
    # force 'position' to be the second column
    if 'position' in df.columns:
        pos_series = df.pop('position')
        df.insert(1, 'position', pos_series)
    if df.empty:
        return None
    return df


def main():
    import sqlite3
    import re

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
        "https://mcla.us/teams/vanderbilt/2026/stats",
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

    # default schema columns for an empty table
    default_cols = ['#', 'PLAYER', 'position', 'GP', 'G', 'A', 'PO', 'SH', 'GB', 'PN', 'CTO', 'FO-W', 'FO-L', 'profile_url']

    failed_teams = []

    conn = sqlite3.connect('player_stats.sqlite3')
    for url in teams:
        print(f"→ scraping {url}")
        try:
            df = get_player_stats(url)
            if df is None:
                raise ValueError("No data scraped")
            table_cols = df.columns.tolist()
            if df.empty:
                print(f"  ⚠ {url} has zero players, creating empty table")
            team = df['team'].iat[0]
            # sanitize table name
            table_name = re.sub(r'[^0-9a-zA-Z]+', '_', team.lower()).strip('_')
            # drop team column and write real data
            df = df.drop(columns=['team'])
            df.to_sql(table_name, conn, if_exists='replace', index=False)
            print(f"  ✓ wrote {len(df)} rows to table '{table_name}'")
        except Exception as e:
            if "404" in str(e) or "Not Found" in str(e):
                print(f"✗ failed {url}: {e} (skipping due to missing page)")
                continue
            print(f"✗ failed {url}: {e}")
            failed_teams.append((url, str(e)))
            # create an empty table with default schema
            cols = table_cols if 'table_cols' in locals() else default_cols
            m = re.search(r'/teams/([^/]+)/', url)
            team = m.group(1).replace('_', ' ').title() if m else url
            table_name = re.sub(r'[^0-9a-zA-Z]+', '_', team.lower()).strip('_')
            col_defs = []
            for c in cols:
                typ = "INTEGER" if c in ['GP','G','A','PO','SH','GB','PN','CTO','FO-W','FO-L'] else "TEXT"
                col_defs.append(f"\"{c}\" {typ}")
            create_sql = f"CREATE TABLE IF NOT EXISTS \"{table_name}\" ({', '.join(col_defs)});"
            conn.execute(create_sql)
            conn.commit()
            print(f"  ✓ created empty table '{table_name}'")

    if failed_teams:
        print("\n⚠️ Teams that failed to parse:")
        for url, error in failed_teams:
            print(f"- {url}: {error}")
    else:
        print("\n✅ All teams parsed successfully")

    conn.close()
    print("✅ All team tables saved in player_stats.sqlite3")

if __name__ == "__main__":
    main()