from services.crop_data_service import CropDataCache

def validate_state_district(state, district):
    try:
        df = CropDataCache.get_cleaned_df()
        state = state.lower()
        district = district.lower()
        return (
            state in set(df["state"].str.lower())
            and district in set(df[df["state"].str.lower() == state]["district"].str.lower())
        )
    except Exception as e:
        print(f"Validation error: {e}")
        return False



