from app.services.lft_evaluation_service import evaluate_lft_status


def test_lft_evaluator():
    bounds = {"alt": 40, "ast": 40, "alp": 120, "totalBilirubin": 21}
    assert evaluate_lft_status({"alt": 30}, bounds) == "Pending"
    assert evaluate_lft_status({"alt": 65, "ast": 30, "alp": 90, "totalBilirubin": 12}, bounds) == "Abnormal"
    assert evaluate_lft_status({"alt": 30, "ast": 28, "alp": 90, "totalBilirubin": 12}, bounds) == "Normal"
    assert evaluate_lft_status({"alt": 30, "ast": 28, "alp": 90, "totalBilirubin": 12}, bounds, is_yearly_screening=True) == "Done Screening Yearly"
