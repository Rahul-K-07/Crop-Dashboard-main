import pandas as pd
import threading

DATA_PATH = "India Agriculture Crop Production.csv"

class CropDataCache:
    _df = None
    _lock = threading.Lock()

    @classmethod
    def get_cleaned_df(cls):
        with cls._lock:
            if cls._df is not None:
                return cls._df
            try:
                df = pd.read_csv(DATA_PATH)
            except FileNotFoundError:
                raise FileNotFoundError(f"CSV file not found: {DATA_PATH}")
            except Exception as e:
                raise Exception(f"Error reading CSV file: {str(e)}")
            # Normalize columns
            df.columns = (
                df.columns.str.strip()
                .str.lower()
                .str.replace(" ", "_")
                .str.replace("(", "")
                .str.replace(")", "")
            )
            
            # Map actual CSV columns to expected names
            # CSV has: 'area', 'production', 'yield' (already calculated)
            # We need: 'area_hectares', 'production_tonnes', 'yield'
            column_mapping = {
                "area": "area_hectares",
                "production": "production_tonnes",
            }
            df.rename(columns=column_mapping, inplace=True)
            
            # Filter to only use rows with Hectare and Tonnes units for consistency
            if "area_units" in df.columns:
                df = df[df["area_units"].astype(str).str.strip().str.lower() == "hectare"]
            if "production_units" in df.columns:
                df = df[df["production_units"].astype(str).str.strip().str.lower() == "tonnes"]
            
            # If yield column exists and is valid, use it; otherwise calculate
            if "yield" in df.columns:
                df["yield"] = pd.to_numeric(df["yield"], errors="coerce")
            else:
                df["yield"] = 0
            
            # Handle types - convert to numeric
            # Year is in format "2001-02", extract first part
            if "year" in df.columns:
                df["year"] = df["year"].astype(str).str.split("-").str[0]
                df["year"] = pd.to_numeric(df["year"], errors="coerce")
            
            for col in ["area_hectares", "production_tonnes"]:
                if col in df.columns:
                    df[col] = pd.to_numeric(df[col], errors="coerce")
            
            # Filter out invalid rows
            required_cols = ["state", "district", "crop", "season", "year", "area_hectares", "production_tonnes"]
            df = df.dropna(subset=[col for col in required_cols if col in df.columns])
            
            df = df[(df["area_hectares"] > 0) & (df["production_tonnes"] >= 0) & (df["year"] > 0)]
            
            # Feature engineering - calculate yield if not already valid
            if "yield" not in df.columns or df["yield"].isna().all():
                df["yield"] = df["production_tonnes"] / df["area_hectares"]
            df["yield"] = df["yield"].replace([float("inf"), -float("inf")], pd.NA).fillna(0)
            group_cols = ["state", "district", "crop"]
            avg_yield = df.groupby(group_cols)["yield"].mean().rename("avg_yield")
            avg_prod = df.groupby(group_cols)["production_tonnes"].mean().rename("avg_production")
            prod_var = df.groupby(group_cols)["production_tonnes"].var(ddof=0).fillna(0).rename("production_variance")
            stats = pd.concat([avg_yield, avg_prod, prod_var], axis=1).reset_index()
            df = df.merge(stats, on=group_cols, how="left")
            cls._df = df
            return df

def get_yearly_trend(state, district, crop=None):
    df = CropDataCache.get_cleaned_df()
    q = ((df["state"].str.lower() == state.lower()) &
         (df["district"].str.lower() == district.lower()))
    if crop:
        q &= (df["crop"].str.lower() == crop.lower())
    group = df[q].groupby("year").agg({
        "production_tonnes": "sum",
        "yield": "mean"
    }).reset_index().sort_values("year")
    return [
        {
            "year": int(row["year"]),
            "production_tonnes": float(row["production_tonnes"]),
            "yield": float(row["yield"])
        }
        for _, row in group.iterrows()
    ]

def get_top_crops_by_yield(state, district, limit=5):
    df = CropDataCache.get_cleaned_df()
    filtered = df[
        (df["state"].str.lower() == state.lower()) &
        (df["district"].str.lower() == district.lower())
    ]
    crops = (
        filtered.groupby("crop")["yield"].mean()
        .sort_values(ascending=False)
        .head(limit)
        .reset_index()
    )
    result = crops.to_dict(orient="records")
    # Convert numpy types to native Python types for JSON serialization
    for item in result:
        if "yield" in item:
            item["yield"] = float(item["yield"])
        if "crop" in item:
            item["crop"] = str(item["crop"])
    return result

def get_seasonal_best_crops(state, district, season, limit=5):
    df = CropDataCache.get_cleaned_df()
    f = (
        (df["state"].str.lower() == state.lower()) &
        (df["district"].str.lower() == district.lower()) &
        (df["season"].str.lower() == season.lower())
    )
    group = (
        df[f]
        .groupby("crop").agg(avg_yield=("yield", "mean"), production_variance=("production_tonnes", "var"))
        .reset_index()
    )
    group["production_variance"] = group["production_variance"].fillna(0)
    best = group.sort_values(["avg_yield", "production_variance"], ascending=[False, True]).head(limit)
    result = best.to_dict(orient="records")
    # Convert numpy types to native Python types for JSON serialization
    for item in result:
        for key in item:
            if isinstance(item[key], (pd.Series, pd.core.arrays.numeric.NumericArray)):
                item[key] = float(item[key])
            elif pd.isna(item[key]):
                item[key] = 0.0
            else:
                item[key] = float(item[key]) if isinstance(item[key], (int, float)) else str(item[key])
    return result

def get_crop_risk_indicator(state, district, crop):
    df = CropDataCache.get_cleaned_df()
    filtered = df[
        (df["state"].str.lower() == state.lower()) &
        (df["district"].str.lower() == district.lower()) &
        (df["crop"].str.lower() == crop.lower())
    ]
    variance = filtered["production_variance"].mean()
    if pd.isnull(variance):
        return {"risk_level": "unknown", "variance": None}
    if variance < 1000:
        risk = "low"
    elif variance < 10000:
        risk = "medium"
    else:
        risk = "high"
    return {"risk_level": risk, "variance": float(variance) if variance is not None else None}



