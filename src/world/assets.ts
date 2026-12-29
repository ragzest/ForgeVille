/** A model file in `public/assets/<folder>/<id>.glb`, under the app's base URL. */
export function assetUrl(folder: string, id: string, base: string = import.meta.env.BASE_URL): string {
  return `${base}assets/${folder}/${id}.glb`;
}
