// Vite: importing a file with ?url gives the address it is served from
declare module '*?url' {
  const url: string;
  export default url;
}
