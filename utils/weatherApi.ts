import { cityKey, validCity, weatherCode, type City, type Forecast } from './environment';

const fields = 'weather_code,cloud_cover,precipitation,wind_speed_10m,wind_direction_10m';
export function forecastURL(city: City) {
  if (!validCity(city)) throw Error('请重新选择城市');
  return (
    'https://api.open-meteo.com/v1/forecast?latitude=' +
    city.lat +
    '&longitude=' +
    city.lon +
    '&current=' +
    fields +
    '&daily=sunrise,sunset&timezone=auto&forecast_days=2'
  );
}
export function cityURL(name: string) {
  return (
    'https://geocoding-api.open-meteo.com/v1/search?name=' +
    encodeURIComponent(name.trim()) +
    '&count=10&language=zh&format=json'
  );
}
export async function requestWeather(url: string, controller: AbortController) {
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw Error('天气服务暂时不可用');
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}
export function parseForecast(data: any, city: City, at: number): Forecast {
  const c = data?.current,
    daily = data?.daily;
  if (
    !c ||
    !fields.split(',').every((k) => Number.isFinite(c[k])) ||
    typeof data.timezone !== 'string' ||
    !data.timezone ||
    c.weather_code < 0 ||
    c.weather_code > 99
  )
    throw Error('天气数据不完整');
  const time = (value: unknown) => {
    if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d$/.test(value))
      return -1;
    return Number(value.slice(11, 13)) * 60 + Number(value.slice(14));
  };
  const sun: Forecast['sun'] = [];
  if (Array.isArray(daily?.time))
    daily.time.slice(0, 2).forEach((date: string, i: number) => {
      const rise = time(daily.sunrise?.[i]),
        set = time(daily.sunset?.[i]);
      if (typeof date === 'string' && rise >= 0 && set > rise) sun.push({ date, rise, set });
    });
  return {
    ...weatherCode(
      c.weather_code,
      c.cloud_cover,
      c.precipitation,
      c.wind_speed_10m,
      c.wind_direction_10m,
    ),
    key: cityKey(city),
    at,
    zone: data.timezone,
    sun,
  };
}
export function parseCities(data: any): City[] {
  if (!Array.isArray(data?.results)) return [];
  return data.results
    .map((r: any) => ({
      name: [...new Set([r?.name, r?.admin1, r?.country].filter(Boolean))].join(' · '),
      lat: r?.latitude,
      lon: r?.longitude,
    }))
    .filter(validCity)
    .slice(0, 8);
}
// Common Chinese names remain searchable even when the geocoder is unreachable.
const places: [string, number, number][] = [
  ['北京', 39.9, 116.4],
  ['天津', 39.13, 117.2],
  ['上海', 31.23, 121.47],
  ['重庆', 29.56, 106.55],
  ['广州', 23.13, 113.26],
  ['深圳', 22.54, 114.06],
  ['南京', 32.06, 118.8],
  ['杭州', 30.27, 120.15],
  ['武汉', 30.59, 114.3],
  ['长沙', 28.23, 112.94],
  ['成都', 30.57, 104.07],
  ['西安', 34.34, 108.94],
  ['郑州', 34.75, 113.63],
  ['合肥', 31.82, 117.23],
  ['济南', 36.65, 117.12],
  ['青岛', 36.07, 120.38],
  ['哈尔滨', 45.8, 126.53],
  ['长春', 43.82, 125.32],
  ['沈阳', 41.81, 123.43],
  ['石家庄', 38.04, 114.51],
  ['太原', 37.87, 112.55],
  ['福州', 26.08, 119.3],
  ['厦门', 24.48, 118.09],
  ['昆明', 25.04, 102.71],
  ['海口', 20.04, 110.32],
  ['贵阳', 26.65, 106.63],
  ['南宁', 22.82, 108.37],
  ['南昌', 28.68, 115.86],
  ['兰州', 36.06, 103.83],
  ['乌鲁木齐', 43.83, 87.62],
  ['西宁', 36.62, 101.78],
  ['呼和浩特', 40.84, 111.75],
  ['拉萨', 29.65, 91.12],
  ['银川', 38.49, 106.23],
  ['苏州', 31.3, 120.59],
  ['香港', 22.32, 114.17],
  ['澳门', 22.2, 113.55],
  ['台北', 25.03, 121.56],
];
export function localCities(input: string) {
  const q = input.trim().replace(/市$/, '');
  return q
    ? places.filter(([name]) => name.includes(q)).map(([name, lat, lon]) => ({ name, lat, lon }))
    : [];
}
