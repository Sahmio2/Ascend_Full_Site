import Link from "next/link";
import type { ReactNode } from "react";
import type { MealDay } from "@/server/meals";
import FoodForm from "./FoodForm";
import MealActions, { MealTick, RemoveFood } from "./MealActions";
import PortalIcon from "./PortalIcon";
import { BackLink, BackTitle, PlanViews, Swap } from "./PortalPages";
import ShoppingList from "./ShoppingList";
import { dayDate, fullDate, mealFoods, mealForNow, mealStates, plural, portion, slug } from "./view";

type Meal = MealDay["meals"][number];

/** Links keep the chosen day. Today needs none. */
function link(data: MealDay, path: string, values: Record<string, string> = {}) {
  const query = new URLSearchParams(data.isToday ? values : { ...values, day: data.day }).toString();
  return query ? `${path}?${query}` : path;
}
const backToMeals = (data: MealDay) => link(data, "/client/meals");
const mealLink = (data: MealDay, meal: Meal) => link(data, `/client/meals/${slug(meal.meal)}`);
const changeLink = (data: MealDay, meal: Meal) => link(data, "/client/meals/add", { meal: slug(meal.meal) });

function FoodRows({ foods }: { foods: { name: string; amount: string; swap?: string }[] }) {
  return <ul className="ac-foods">{foods.map((food, index) => <li key={index}>
    <div><strong>{food.name}</strong>{food.swap?.trim() && <Swap>{food.swap}</Swap>}</div><span>{food.amount}</span>
  </li>)}</ul>;
}
const planned = (meal: Meal) => meal.foods.map(food => ({ name: food.name, amount: portion(food), swap: food.swap }));

export function MealsPage({ data, week, now }: { data: MealDay; week: boolean; now: Date }) {
  const showWeek = week || !data.isToday;
  const count = data.meals.length ? `${data.recorded} of ${plural(data.meals.length, "meal")} recorded` : "";
  // Today opens on the meal to record now. Every other meal stays one line.
  const current = data.isToday ? mealForNow(data.meals.map(meal => meal.status ? { ...meal, foods: [] } : meal), now)?.meal : undefined;
  return (
    <>
      <div className="ac-title"><h1>Plan</h1><p>{data.isToday ? count : fullDate.format(dayDate(data.day))}</p></div>
      <PlanViews current="meals" />
      <nav className="ac-filter" aria-label="Meals">
        <Link href="/client/meals" aria-current={showWeek ? undefined : "page"} prefetch={false}>Today</Link>
        <Link href="/client/meals?view=week" aria-current={showWeek ? "page" : undefined} prefetch={false}>This week</Link>
      </nav>
      {showWeek && <>
        <ul className="ac-days ac-day-picker" aria-label="Choose a day">
          {data.week.map(({ date, recorded }) => (
            <li key={date}>
              <Link href={`/client/meals?view=week&day=${date}`} aria-current={date === data.day ? "date" : undefined} prefetch={false}>
                <span className="ac-sr">{fullDate.format(dayDate(date))}{recorded !== "no" && `, ${recorded} meals recorded`}</span>
                <span aria-hidden="true">{fullDate.format(dayDate(date)).charAt(0)}</span>
                <b aria-hidden="true">{Number(date.slice(-2))}</b>
                <i aria-hidden="true">{recorded === "all" ? <PortalIcon name="check" /> : recorded === "some" && <span />}</i>
              </Link>
            </li>
          ))}
        </ul>
        <h2 className="ac-day-title">{data.isToday ? "Today" : fullDate.format(dayDate(data.day))}{!data.isFuture && !data.isToday && count && <small>{count}</small>}</h2>
      </>}
      <div className="ac-stack">
        {data.meals.length > 0 && <ul className="ac-card ac-meals">{data.meals.map(meal => {
          const summary = <Link className="ac-meal-text" href={mealLink(data, meal)} prefetch={false}><small>{meal.meal}</small><strong>{mealFoods(meal)}</strong></Link>;
          if (meal.meal === current) return <li key={meal.meal} className="ac-meal-now">
            {summary}
            <FoodRows foods={planned(meal)} />
            <MealActions day={data.day} meal={meal.meal} changeHref={changeLink(data, meal)} />
          </li>;
          const canTick = !data.isFuture && (!meal.status || meal.status === "PLANNED");
          return <li key={meal.meal} className="ac-meal">
            {summary}
            {canTick ? <MealTick day={data.day} meal={meal.meal} eaten={meal.status === "PLANNED"} /> : meal.status && <b>{mealStates[meal.status]}</b>}
          </li>;
        })}</ul>}
        {!data.planned && (data.logs.length > 0
          ? <ul className="ac-card ac-meals">{data.logs.map(log => <li key={log.id} className="ac-meal"><span className="ac-meal-text"><strong>{log.name}</strong></span><b>{mealStates[log.status]}</b></li>)}</ul>
          : <p className="ac-muted">Your current plan started after this day.</p>)}
        {data.extras.length > 0 && <section aria-labelledby="ac-extra-title">
          <h2 id="ac-extra-title">Added {data.isToday ? "today" : "this day"}</h2>
          <ul className="ac-rows">{data.extras.map(food => <li key={food.id} className="ac-row ac-extra">
            <span><strong>{food.name}</strong><small>{[`${food.grams} g`, food.state].filter(Boolean).join(" · ")}</small></span>
            <RemoveFood id={food.id} name={food.name} />
          </li>)}</ul>
        </section>}
        <div className="ac-pills">
          {!data.isFuture && <Link href={link(data, "/client/meals/add")} prefetch={false}><PortalIcon name="plus" /> Add food</Link>}
          <Link href="/client/meals/shopping" prefetch={false}><PortalIcon name="basket" /> Shopping list</Link>
        </div>
      </div>
    </>
  );
}

export function MealPage({ data, meal }: { data: MealDay; meal: Meal }) {
  const back = backToMeals(data);
  return (
    <>
      <div className="ac-meal-top"><BackLink href={back} label="Back to your meals" /><PortalIcon name="meal" /></div>
      <div className="ac-title ac-detail-title">
        <p>{[!data.isToday && fullDate.format(dayDate(data.day)), meal.meal].filter(Boolean).join(" · ")}</p>
        <h1>{mealFoods(meal)}</h1>
      </div>
      {meal.eaten.length > 0 && <>
        <h2 className="ac-subtitle">What you ate</h2>
        <FoodRows foods={meal.eaten.map(food => ({ name: food.name, amount: [`${food.grams} g`, food.state].filter(Boolean).join(" ") }))} />
        <h2 className="ac-subtitle">In your plan</h2>
      </>}
      <FoodRows foods={planned(meal)} />
      {data.isFuture ? <p className="ac-muted">You can record this meal on the day.</p>
        : <MealActions day={data.day} meal={meal.meal} status={meal.status} back={back} changeHref={changeLink(data, meal)} />}
    </>
  );
}

export function AddFoodPage({ data, meal, known }: { data: MealDay; meal?: Meal; known: { names: string[]; recent: { name: string; state: string; grams: number }[] } }) {
  // A changed meal starts from what is already known, so only the difference needs typing.
  const start = !meal ? [] : meal.eaten.length
    ? meal.eaten.map(food => ({ name: food.name, state: food.state, grams: String(food.grams) }))
    : meal.foods.map(food => ({ name: food.name.trim(), state: food.weighed.trim().toLowerCase(), grams: food.grams.trim() }));
  const detail: ReactNode = [!data.isToday && fullDate.format(dayDate(data.day)), meal && `Instead of ${mealFoods(meal)}`].filter(Boolean).join(" · ");
  return (
    <>
      <BackTitle href={meal ? mealLink(data, meal) : backToMeals(data)} title={meal ? "What did you eat?" : "Add food"} detail={detail} />
      <FoodForm day={data.day} known={known.names} recent={known.recent} back={backToMeals(data)} start={start}
        meal={meal && { name: meal.meal, changed: meal.eaten.length > 0 }} />
      <ul className="ac-later" aria-label="Not ready yet">
        <li><PortalIcon name="camera" /><span><strong>Snap meal</strong><small>Coming later</small></span></li>
        <li><PortalIcon name="barcode" /><span><strong>Scan barcode</strong><small>Coming later</small></span></li>
      </ul>
    </>
  );
}

export function ShoppingPage({ items, storageKey }: { items: { key: string; name: string; amount: string }[]; storageKey: string }) {
  return (
    <>
      <BackTitle href="/client/meals" title="Shopping list" />
      <ShoppingList items={items} storageKey={storageKey} />
      <p className="ac-muted">Weights are as written in your plan. Food changes weight when you cook it, so buy by eye for anything marked cooked.</p>
    </>
  );
}
