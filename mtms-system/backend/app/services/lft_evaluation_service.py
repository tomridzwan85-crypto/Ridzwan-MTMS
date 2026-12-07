def evaluate_lft_status(
    components: dict[str, float | None],
    upper_bounds: dict[str, float],
    is_yearly_screening: bool = False,
    mark_pending: bool = False,
) -> str:
    required = ("alt", "ast", "alp", "totalBilirubin")
    missing = [k for k in required if components.get(k) is None]
    abnormal = [
        k
        for k in required
        if components.get(k) is not None and float(components[k]) > float(upper_bounds[k])
    ]
    if abnormal:
        return "Abnormal"
    if mark_pending or missing:
        return "Pending"
    if is_yearly_screening:
        return "Done Screening Yearly"
    return "Normal"
