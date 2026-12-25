import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { calendarDay, getCalendar } from "@/server/client-portal";
import { getMealDay, knownFoods, weekOfFood, type MealDay } from "@/server/portal-meals";
import FoodForm from "./FoodForm";
import MealActions, { MealTick } from "./MealActions";
import { mealDate, mealStates, mealToRecord } from "./plan-data";
import PortalIcon from "./PortalIcon";
import { clock, fullDate, planViews, plural, Title, Views, weekday, type Client } from "./PortalPages";
import RemoveFood from "./RemoveFood";
import ShoppingList from "./ShoppingList";

type Search = Record<string, string | string[] | undefined>;
type Props = { client: Client; search: Search };
type Meal = MealDay["meals"][number];

const text = (value: Search[string]) => typeof value === "string" ? value : undefined;
const noon = (day: string) => new Date(`${day}T12:00:00+01:00`);

/** Meal links keep the chosen day. Today needs none. */
function mealHref(data: MealDay, path: string, values: Record<string, string> = {}) {
  const query = new URLSearchParams(data.isToday ? values : { ...values, day: data.day }).toString();
  return query ? `${path}?${query}` : path;
}

export async function NutritionPage({ client, search }: Props) {
  const data = await getMealDay(client, text(search.day));
  if (search.meal !== undefined) {
    const meal = data.meals.find(item => item.key === search.meal);
    if (!meal) notFound();
    return <MealDetail data={data} meal={meal} />;
  }
  const week = search.view === "week" || !data.isToday;
  const count = data.meals.length ? `${data.recorded} of ${plural(data.meals.length, "meal")} recorded` : undefined;
  // Today opens on the meal to record now. Every other meal stays one line.
  const now = data.isToday ? mealToRecord(data.meals.filter(meal => meal.kind && !meal.status), data.day, data.now) : undefined;
  return <>
    <Title subtitle={data.isToday ? count : undefined}>Plan</Title>
    <Views label="Plan view" items={planViews} current="/client/nutrition" />
    <nav className="ac-views ac-filter ac-days-filter" aria-label="Meals">
      <Link href="/client/nutrition" aria-current={week ? undefined : "page"} prefetch={false}>Today</Link>
      <Link href="/client/nutrition?view=week" aria-current={week ? "page" : undefined} prefetch={false}>This week</Link>
    </nav>
    {week && <>
      <ul className="ac-days ac-day-picker">{data.dates.map((date, index) => {
        const day = calendarDay(date);
        const progress = data.progress[index];
        return <li key={day}><Link href={`/client/nutrition?view=week&day=${day}`} aria-current={day === data.day ? "date" : undefined} prefetch={false}>
          <span className="ac-sr">{fullDate.format(date)}{progress !== "none" && `, ${progress} meals recorded`}</span>
          <span aria-hidden="true">{weekday.format(date).slice(0, 1)}</span>
          <b aria-hidden="true">{Number(day.slice(-2))}</b>
          <i aria-hidden="true">{progress === "all" ? <PortalIcon name="check" /> : progress === "some" && <span />}</i>
        </Link></li>;
      })}</ul>
      <div className="ac-day-title"><h2>{fullDate.format(noon(data.day))}</h2>
        {!data.isFuture && count && <p className="ac-muted">{count}</p>}</div>
    </>}
    <div className="ac-detail">
      {data.meals.length > 0 && <ul className="ac-card ac-meals">{data.meals.map(meal => {
        const href = mealHref(data, "/client/nutrition", { meal: meal.key });
        const summary = <Link className="ac-meal-text" href={href} prefetch={false}><small>{mealWhen(meal, data.day)}</small><strong>{meal.food || meal.name}</strong></Link>;
        if (meal === now && meal.kind) return <li key={meal.key} className="ac-meal-now">
          {summary}
          <FoodRows foods={meal.foods} />
          {meal.steps.length > 0 && <Link className="ac-prepare" href={`${href}#prepare`} prefetch={false}>How to prepare it <PortalIcon name="chevron" /></Link>}
          <MealActions date={data.day} name={meal.name} type={meal.kind} changeHref={mealHref(data, "/client/add-food", { meal: meal.key })} />
        </li>;
        const canTick = meal.kind && !data.isFuture && (!meal.status || meal.status === "PLANNED");
        return <li key={meal.key} className="ac-meal">
          {summary}
          {canTick && meal.kind ? <MealTick date={data.day} name={meal.name} type={meal.kind} eaten={meal.status === "PLANNED"} />
            : meal.status && <b>{mealStates[meal.status]}</b>}
        </li>;
      })}</ul>}
      {!data.planned && (data.logs.length > 0
        ? <ul className="ac-card ac-meals">{data.logs.map(log => <li key={log.id} className="ac-meal"><span className="ac-meal-text"><strong>{log.mealName}</strong></span><b>{mealStates[log.status]}</b></li>)}</ul>
        : <p className="ac-muted ac-empty">Your current plan started after this day.</p>)}
      {data.planned && !data.meals.length && <p className="ac-muted ac-empty">Sahmi hasn’t added any meals yet.</p>}
      {data.extras.length > 0 && <section aria-labelledby="ac-extra-title">
        <h2 id="ac-extra-title" className="ac-section-title">Added {data.isToday ? "today" : "this day"}</h2>
        <ul className="ac-rows">{data.extras.map(food => <li key={food.id} className="ac-row ac-extra">
          <span><strong>{food.name}</strong><small>{[`${food.grams} g`, food.state].filter(Boolean).join(" · ")}</small></span>
          <RemoveFood id={food.id} name={food.name} />
        </li>)}</ul>
      </section>}
      <div className="ac-pills">
        {!data.isFuture && <Link className="ac-pill" href={mealHref(data, "/client/add-food")} prefetch={false}><PortalIcon name="plus" /> Add food</Link>}
        {data.meals.length > 0 && <Link className="ac-pill" href="/client/groceries" prefetch={false}><PortalIcon name="basket" /> Shopping list</Link>}
      </div>
    </div>
  </>;
}

function mealWhen(meal: Meal, day: string) {
  const time = mealDate(day, meal.time);
  return [meal.food && meal.name, time ? clock.format(time) : meal.time].filter(Boolean).join(" · ");
}

function FoodRows({ foods }: { foods: { name: string; amount: ReactNode }[] }) {
  return <ul className="ac-food-rows">{foods.map((food, index) => <li key={index}><strong>{food.name}</strong><span>{food.amount}</span></li>)}</ul>;
}

function MealDetail({ data, meal }: { data: MealDay; meal: Meal }) {
  const back = mealHref(data, "/client/nutrition");
  return <div className="ac-meal-page">
    <div className="ac-meal-top">
      <Link className="ac-round ac-glass" href={back} aria-label="Back to meals" prefetch={false}><PortalIcon name="back" /></Link>
      <PortalIcon name="meal" />
    </div>
    <p className="ac-muted">{[!data.isToday && weekday.format(noon(data.day)), mealWhen(meal, data.day)].filter(Boolean).join(" · ")}</p>
    <h1>{meal.food || meal.name}</h1>
    {meal.eaten.length > 0 && <><h2>What you ate</h2>
      <FoodRows foods={meal.eaten.map(food => ({ name: [food.name, food.state].filter(Boolean).join(", "), amount: `${food.grams} g` }))} /></>}
    <h2>On your plan</h2>
    <FoodRows foods={meal.foods} />
    {meal.steps.length > 0 && <><h2 id="prepare">How to prepare it</h2>
      <ol className="ac-steps">{meal.steps.map((step, index) => <li key={index}>{step}</li>)}</ol></>}
    {!meal.kind ? <p className="ac-bar ac-muted">This meal can’t be recorded yet. Tell Sahmi at your next check-in.</p>
      : data.isFuture ? <p className="ac-bar ac-muted">You can record this meal on the day.</p>
        : <MealActions date={data.day} name={meal.name} type={meal.kind} status={meal.status} back={back}
          changeHref={mealHref(data, "/client/add-food", { meal: meal.key })} />}
  </div>;
}

export async function AddFoodPage({ client, search }: Props) {
  const [data, known] = await Promise.all([getMealDay(client, text(search.day)), knownFoods(client)]);
  const meal = search.meal === undefined ? undefined : data.meals.find(item => item.key === search.meal);
  if (data.isFuture || (search.meal !== undefined && !meal?.kind)) notFound();
  const back = mealHref(data, "/client/nutrition");
  // A changed meal starts from what is already known, so only the difference needs typing.
  const start = !meal ? [] : meal.eaten.length
    ? meal.eaten.map(food => ({ name: food.name, state: food.state ?? "", grams: String(food.grams) }))
    : meal.foods.map(food => ({ name: food.name, state: "", grams: food.amount.match(/^([\d,.]+)\s*g$/i)?.[1].replaceAll(",", "") ?? "" }));
  return <>
    <Title back={{ href: meal ? mealHref(data, "/client/nutrition", { meal: meal.key }) : back, label: "Back" }}
      subtitle={[!data.isToday && fullDate.format(noon(data.day)), meal && `Instead of ${meal.food || meal.name}`].filter(Boolean).join(" · ") || undefined}>
      {meal ? "What did you eat?" : "Add food"}</Title>
    <div className="ac-detail">
      <FoodForm date={data.day} known={known.names} recent={known.recent} back={back} start={start}
        meal={meal?.kind && { type: meal.kind, name: meal.name, changed: meal.eaten.length > 0 }} />
      <ul className="ac-later" aria-label="Coming soon">
        <li><PortalIcon name="camera" /><span><strong>Snap meal</strong><small>Coming soon</small></span></li>
        <li><PortalIcon name="barcode" /><span><strong>Scan barcode</strong><small>Coming soon</small></span></li>
      </ul>
    </div>
  </>;
}

export function ShoppingPage({ client }: { client: Client }) {
  const items = weekOfFood(client.programme.nutritionJson);
  return <>
    <Title back={{ href: "/client/nutrition?view=week", label: "Back to this week" }}>Shopping list</Title>
    <div className="ac-detail">
      {items.length ? <>
        <ShoppingList items={items} storageKey={`ascend-shopping-${client.programme.id}-${calendarDay(getCalendar().weekStart)}`} />
        <p className="ac-muted ac-empty">Weights are as written in your plan, so cooked food weighs more or less than what you buy.</p>
      </> : <p className="ac-muted ac-empty">Your list will appear when Sahmi adds meals to your plan.</p>}
    </div>
  </>;
}
