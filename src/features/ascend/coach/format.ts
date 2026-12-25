const lagos = { timeZone: "Africa/Lagos" };
const date = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", ...lagos });
const dateTime = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", ...lagos });
const day = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", ...lagos });
const today = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", ...lagos });

export const formatDate = (value: Date) => date.format(value);
export const formatDateTime = (value: Date) => dateTime.format(value);
/** Such as "Wed 30 Dec". */
export const formatDay = (value: Date) => day.format(value).replace(",", "");
export const formatToday = () => today.format(new Date());
