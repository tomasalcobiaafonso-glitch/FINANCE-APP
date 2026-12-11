declare module "virtual:emojis/*" {
  const desenhos: Record<string, string>;
  export default desenhos;
}
declare module "virtual:logos" { const logos: Record<string, { cor: string; svg?: string }>; export default logos; }
