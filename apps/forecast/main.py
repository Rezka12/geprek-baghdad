from datetime import date, timedelta
from decimal import ROUND_CEILING, Decimal
from statistics import mean

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

app = FastAPI(title="Prediksi Penjualan Ayam Baghdad")
MINIMUM_DAYS = 14


class Observation(BaseModel):
    date: date
    portions: int = Field(ge=0)


class Ingredient(BaseModel):
    id: int
    name: str
    unit: str
    quantity: Decimal = Field(gt=0)
    purchase_step: Decimal = Field(gt=0)


class MenuMix(BaseModel):
    portions: int = Field(gt=0)
    recipe: list[Ingredient]


class ForecastRequest(BaseModel):
    history: list[Observation] = Field(max_length=180)
    start: date
    days: int = Field(default=7, ge=1, le=14)
    menu_mix: list[MenuMix] = Field(default_factory=list)


def estimate(history: list[Observation], target: date, seasonal: bool) -> float:
    same_weekday = [row.portions for row in history if row.date.weekday() == target.weekday()]
    if seasonal and len(same_weekday) >= 2:
        return mean(same_weekday[-6:])
    return mean(row.portions for row in history[-14:])


def recommend(menu_mix: list[MenuMix], predicted_portions: int) -> list[dict]:
    if not menu_mix or any(not menu.recipe for menu in menu_mix):
        return []
    total_sales = sum(menu.portions for menu in menu_mix)
    ingredients = {}
    amounts: dict[int, Decimal] = {}
    for menu in menu_mix:
        expected_sales = Decimal(predicted_portions * menu.portions) / total_sales
        for ingredient in menu.recipe:
            ingredients[ingredient.id] = ingredient
            amounts[ingredient.id] = amounts.get(ingredient.id, Decimal(0)) + expected_sales * ingredient.quantity

    recommendations = []
    for ingredient_id, amount in amounts.items():
        item = ingredients[ingredient_id]
        rounded = (amount / item.purchase_step).to_integral_value(rounding=ROUND_CEILING) * item.purchase_step
        if rounded:
            recommendations.append({"id": item.id, "name": item.name, "unit": item.unit, "quantity": float(rounded)})
    return sorted(recommendations, key=lambda item: item["name"].casefold())


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/forecast")
def forecast(request: ForecastRequest):
    history = sorted(request.history, key=lambda row: row.date)
    dates = {row.date for row in history}
    if len(dates) != len(history) or any(day >= request.start for day in dates):
        raise HTTPException(422, "Tanggal riwayat harus unik dan sebelum tanggal prediksi.")
    if len(history) < MINIMUM_DAYS:
        return {"status": "insufficient_history", "observations": len(history), "minimum_days": MINIMUM_DAYS, "predictions": []}

    evaluation_start = max(7, len(history) - 14)
    errors = {
        seasonal: mean(
            abs(history[index].portions - estimate(history[:index], history[index].date, seasonal))
            for index in range(evaluation_start, len(history))
        )
        for seasonal in (False, True)
    }
    seasonal = errors[True] < errors[False]
    predictions = []
    for offset in range(request.days):
        target = request.start + timedelta(days=offset)
        predictions.append({"date": target, "portions": round(estimate(history, target, seasonal))})

    return {
        "status": "ready",
        "observations": len(history),
        "method": "weekday_average" if seasonal else "recent_average",
        "mae": round(errors[seasonal], 2),
        "predictions": predictions,
        "recommendations": recommend(request.menu_mix, predictions[0]["portions"]),
    }
