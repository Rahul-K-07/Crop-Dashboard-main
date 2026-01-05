from flask import Blueprint, request, jsonify
from services.crop_data_service import (
    get_yearly_trend,
    get_top_crops_by_yield,
    get_seasonal_best_crops,
    get_crop_risk_indicator
)
from utils.validation import validate_state_district

crop_intelligence_bp = Blueprint('crop_intelligence', __name__)

@crop_intelligence_bp.route("/api/crop-performance")
def crop_performance():
    try:
        state = request.args.get("state")
        district = request.args.get("district")
        crop = request.args.get("crop")
        if not state or not district:
            return jsonify({"error": "state and district are required params"}), 400
        if not validate_state_district(state, district):
            return jsonify({"error": "Invalid state or district"}), 400
        trend = get_yearly_trend(state, district, crop)
        return jsonify({"trend": trend})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@crop_intelligence_bp.route("/api/top-efficient-crops")
def top_efficient_crops():
    try:
        state = request.args.get("state")
        district = request.args.get("district")
        if not state or not district:
            return jsonify({"error": "state and district are required"}), 400
        if not validate_state_district(state, district):
            return jsonify({"error": "Invalid state or district"}), 400

        page = int(request.args.get("page", "1"))
        limit = int(request.args.get("limit", "5"))
        records = get_top_crops_by_yield(state, district, limit=limit * page)
        total = len(records)
        last_page = (total // limit) + (1 if total % limit else 0)
        paginated = records[(page-1)*limit : page*limit]
        return jsonify({"top_crops": paginated, "page": page, "total_records": total, "last_page": last_page})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@crop_intelligence_bp.route("/api/seasonal-suitability")
def seasonal_suitability():
    try:
        state = request.args.get("state")
        district = request.args.get("district")
        season = request.args.get("season")
        if not state or not district or not season:
            return jsonify({"error": "state, district, and season are required"}), 400
        if not validate_state_district(state, district):
            return jsonify({"error": "Invalid state or district"}), 400
        crops = get_seasonal_best_crops(state, district, season)
        return jsonify({"best_crops": crops})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@crop_intelligence_bp.route("/api/crop-risk")
def crop_risk():
    try:
        state = request.args.get("state")
        district = request.args.get("district")
        crop = request.args.get("crop")
        if not state or not district or not crop:
            return jsonify({"error": "state, district, and crop are required"}), 400
        if not validate_state_district(state, district):
            return jsonify({"error": "Invalid state or district"}), 400
        risk = get_crop_risk_indicator(state, district, crop)
        return jsonify(risk)
    except Exception as e:
        return jsonify({"error": str(e)}), 500



