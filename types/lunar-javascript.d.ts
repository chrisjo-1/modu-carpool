declare module "lunar-javascript" {
  export const Solar: {
    fromYmdHms(y: number, m: number, d: number, h: number, mi: number, s: number): {
      getLunar(): { getEightChar(): { getYear(): string; getMonth(): string; getDay(): string; getTime(): string }; getDayInGanZhi(): string };
    };
    fromYmd(y: number, m: number, d: number): { getLunar(): { getDayInGanZhi(): string } };
  };
}
