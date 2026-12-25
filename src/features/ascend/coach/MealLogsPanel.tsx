interface Food { name: string; grams: number; state?: string | null }
interface MealLog { id: string; date: string; mealName: string; status: string; customFoods: Food[] | null }

const labels: Record<string, [string, string]> = {
  PLANNED: ["Eaten", "green"], CHANGED: ["Changed", "gold"], SKIPPED: ["Skipped", "amber"],
};
const describe = (food: Food) => `${food.name}${food.state ? `, ${food.state}` : ""} ${food.grams} g`;

/** What the client said they ate, with anything they swapped in or added. */
export default function MealLogsPanel({ meals, extras }: { meals: MealLog[]; extras: (Food & { id: string; date: string })[] }) {
  const days = [...new Set([...meals, ...extras].map((item) => item.date))].sort().reverse().slice(0, 3);
  if (!days.length) return null;
  return (
    <>
      <div className="rule" />
      <div className="section-title">Meals the client recorded</div>
      {days.map((day) => (
        <ol key={day} className="hold-history">
          {meals.filter((meal) => meal.date === day).map((meal) => {
            const [label, tone] = labels[meal.status] ?? [meal.status, "amber"];
            return (
              <li key={meal.id}>
                <strong>{meal.mealName} <span className={`tag ${tone}`}>{label}</span></strong>
                <small>{day}</small>
                {Array.isArray(meal.customFoods) && meal.customFoods.length > 0 && <p>{meal.customFoods.map(describe).join(" · ")}</p>}
              </li>
            );
          })}
          {extras.filter((food) => food.date === day).map((food) => (
            <li key={food.id}><strong>{describe(food)} <span className="tag gold">Added</span></strong><small>{day}</small></li>
          ))}
        </ol>
      ))}
    </>
  );
}
