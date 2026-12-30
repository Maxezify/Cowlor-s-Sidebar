declare module '*index.worker?worker' {
  const C: new () => Worker;
  export default C;
}
