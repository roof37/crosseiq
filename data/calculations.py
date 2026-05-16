import time

from data.queries import get_all_players_combined


_player_cache = {}
CACHE_TTL = 300


def get_cached_player_data(league="mcla"):
    now = time.time()

    if league in _player_cache:
        cached = _player_cache[league]
        if now - cached["timestamp"] < CACHE_TTL:
            return cached["data"], cached["summary"]

    df, summary = prepare_player_data(league)

    _player_cache[league] = {
        "data": df,
        "summary": summary,
        "timestamp": now
    }

    return df, summary


def prepare_player_data(league="mcla"):
    df = get_all_players_combined(league)

    if df.empty:
        return df, {}

    df = calculate_derived_stats(df)

    summary = {
        "total_players": len(df),
        "total_teams": df["Team"].nunique(),
        "qualified_players": len(df[df["GP"] >= 5])
    }

    return df, summary


def calculate_derived_stats(df):
    gp_safe = df["GP"].replace(0, 1)

    df["PPG"] = (df["P"] / gp_safe).round(2)
    df["GPG"] = (df["G"] / gp_safe).round(2)
    df["APG"] = (df["A"] / gp_safe).round(2)
    df["GBPG"] = (df["GB"] / gp_safe).round(2)

    df["FO_Total"] = df["FOW"] + df["FOL"]
    fo_safe = df["FO_Total"].replace(0, 1)
    df["FO_Pct"] = ((df["FOW"] / fo_safe) * 100).round(1)
    df.loc[df["FO_Total"] < 10, "FO_Pct"] = None

    df["D1_Score"] = (
        df["PPG"] * 40 +
        df["GBPG"] * 10
    ).round(1)

    df["D1_Tier"] = "Prospect"

    return df