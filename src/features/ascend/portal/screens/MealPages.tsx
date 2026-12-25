import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { calendarDay, getCalendar } from "@/server/client-portal";
import { getMealDay, knownFoods, weekOfFood, type MealDay } from "@/server/portal-meals";
import FoodForm from "./FoodForm";
import MealActions from "./MealActions";
import { mealDate, mealStates } from "./plan-data";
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
  const count = data.meals.length ? `${data.recorded} of ${plural(data.meals.length, "meal update")} recorded` : undefined;
  return <>
    <Title subtitle={data.isToday ? count : undefined}>Plan</Title>
    <Views label="Plan view" items={planViews} current="/client/nutrition" />
    <nav className="ac-views ac-filter ac-days-filter" aria-label="Meals">
      <Link href="/client/nutrition" aria-current={week ? undefined : "page"} prefetch={false}>Today</Link>
      <Link href="/client/nutrition?view=week" aria-current={week ? "page" : undefined} prefetch={false}>This week</Link>
    </nav>
    {week && <>
      <ul className="ac-day-picker">{data.dates.map(date => {
        const day = calendarDay(date);
        return <li key={day}><Link href={`/client/nutrition?view=week&day=${day}`} aria-current={day === data.day ? "date" : undefined}
          aria-label={fullDate.format(date)} prefetch={false}>{weekday.format(date).slice(0, 1)}</Link></li>;
      })}</ul>
      <div className="ac-day-title"><h2>{fullDate.format(noon(data.day))}</h2>
        {!data.isFuture && count && <p className="ac-muted">{count}</p>}</div>
    </>}
    <div className="ac-detail">
      {data.meals.length > 0 && <ul className="ac-rows">{data.meals.map(meal => <li key={meal.key}>
        <Link className="ac-card ac-meal" href={mealHref(data, "/client/nutrition", { meal: meal.key })} prefetch={false}>
          <MealSummary name={meal.food || meal.name} detail={sideFoods(meal)} when={mealWhen(meal, data.day)} status={meal.status} />
        </Link>
      </li>)}</ul>}
      {!data.planned && (data.logs.length > 0
        ? <ul className="ac-rows">{data.logs.map(log => <li key={log.id} className="ac-card ac-meal"><MealSummary name={log.mealName} status={log.status} /></li>)}</ul>
        : <p className="ac-muted ac-empty">Your current plan started after this day.</p>)}
      {data.planned && !data.meals.length && <p className="ac-muted ac-empty">Sahmi hasn’t added any meals yet.</p>}
      {data.extras.length > 0 && <section aria-labelledby="ac-extra-title">
        <h2 id="ac-extra-title" className="ac-section-title">Added {data.isToday ? "today" : "this day"}</h2>
        <ul className="ac-rows">{data.extras.map(food => <li key={food.id} className="ac-row ac-extra">
          <span><strong>{food.name}</strong><small>{[`${food.grams} g`, food.state].filter(Boolean).join(" · ")}</small></span>
          <RemoveFood id={food.id} name={food.name} />
        </li>)}</ul>
      </section>}
      {!data.isFuture && <Link className="ac-pill" href={mealHref(data, "/client/add-food")} prefetch={false}><PortalIcon name="plus" /> Add food</Link>}
      {week && data.meals.length > 0 && <Link className="ac-pill" href="/client/groceries" prefetch={false}><PortalIcon name="basket" /> Shopping list</Link>}
    </div>
  </>;
}

function mealWhen(meal: Meal, day: string) {
  const time = mealDate(day, meal.time);
  return [meal.food && meal.name, time ? clock.format(time) : meal.time].filter(Boolean).join(" · ");
}

/** Without a full ingredient list, the card also names what goes with the main food. */
const sideFoods = (meal: Meal) => meal.foods[0]?.name === meal.food ? meal.foods.slice(1).map(food => food.name).join(", ") : "";

function MealSummary({ name, detail, when, status }: { name: string; detail?: string; when?: string; status?: Meal["status"] }) {
  return <>
    <span className="ac-meal-text">{when && <small>{when}</small>}<strong>{name}</strong>{detail && <small>with {detail}</small>}{status && <b>{mealStates[status]}</b>}</span>
    <span className="ac-meal-tile"><PortalIcon name="meal" /></span>
  </>;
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
    <h2>On your plan</h2>
    <FoodRows foods={meal.foods} />
    {meal.eaten.length > 0 && <><h2>What you ate</h2>
      <FoodRows foods={meal.eaten.map(food => ({ name: [food.name, food.state].filter(Boolean).join(", "), amount: `${food.grams} g` }))} /></>}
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
  return <>
    <Title back={{ href: meal ? mealHref(data, "/client/nutrition", { meal: meal.key }) : back, label: "Back" }}
      subtitle={[!data.isToday && fullDate.format(noon(data.day)), meal && `Instead of ${meal.food || meal.name}`].filter(Boolean).join(" · ") || undefined}>
      {meal ? "What did you eat?" : "Add food"}</Title>
    <div className="ac-detail">
      <FoodForm date={data.day} known={known} back={back} meal={meal?.kind && { type: meal.kind, name: meal.name }} />
      <ul className="ac-rows ac-later" aria-label="Not available yet">
        <li className="ac-row"><span className="ac-tile"><PortalIcon name="camera" /></span><span><strong>Snap meal</strong><small>Not available yet</small></span></li>
        <li className="ac-row"><span className="ac-tile"><PortalIcon name="barcode" /></span><span><strong>Scan barcode</strong><small>Not available yet</small></span></li>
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
