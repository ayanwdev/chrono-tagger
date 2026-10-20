import { getTimezoneOffset } from "date-fns-tz";

export const listTimezones = (): { label: string; value: string }[] => {
  const timezones = Intl.supportedValuesOf("timeZone");
  const now = new Date();

  return timezones
    .map((tz) => {
      const offsetMs = getTimezoneOffset(tz, now);
      const offsetMinutes = offsetMs / 1000 / 60;
      const sign = offsetMinutes >= 0 ? "+" : "-";
      const abs = Math.abs(offsetMinutes);
      const hours = String(Math.floor(abs / 60)).padStart(2, "0");
      const minutes = String(abs % 60).padStart(2, "0");
      const gmt =
        minutes === "00"
          ? `GMT ${sign}${hours}`
          : `GMT ${sign}${hours}:${minutes}`;

      return { label: `${gmt} ${tz}`, value: tz, offsetMinutes };
    })
    .sort((a, b) => a.offsetMinutes - b.offsetMinutes)
    .map(({ label, value }) => ({ label, value }));
};
