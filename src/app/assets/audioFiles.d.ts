/** Importing an audio file gives its address. `scripts/build.ts` copies it along. */
declare module "*.ogg" {
  const address: string;
  export default address;
}
declare module "*.wav" {
  const address: string;
  export default address;
}
declare module "*.flac" {
  const address: string;
  export default address;
}
declare module "*.mp3" {
  const address: string;
  export default address;
}
