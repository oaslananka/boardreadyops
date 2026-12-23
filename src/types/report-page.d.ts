/** Static parts of the board report page, bundled by scripts/report-page-assets.mjs. */
declare module "virtual:board-report-page" {
  interface ReportPageFont {
    weight: number;
    subset: string;
    /** WOFF2 file as base64. */
    data: string;
  }
  const page: { script: string; liveScript: string; css: string; body: string; fonts: ReportPageFont[] };
  export default page;
}
