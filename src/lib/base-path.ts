/**
 * 应用 basePath —— 必须与 next.config.ts 的 basePath 保持一致。
 * 换部署入口时两处一起改。凡是绕过 Next 路由、手拼 URL 的地方
 * （window.location、接口返回的图片地址、二维码链接）都必须引用本常量，
 * 否则 basePath 不会自动生效（2026-12-10 登录跳转事故根因）。
 */
export const BASE_PATH = "/checkin";
