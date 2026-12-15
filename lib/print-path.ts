// Paper copies drop the signed-in frame. A sidebar and a menu would print
// beside the report and waste ink on a centre printer.

export function isPlainPrintPath(pathname: string): boolean {
  const path = pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  if (/^\/handoff\/[^/]+\/print$/.test(path)) return true;
  return /^\/spreadsheet\/print\/(roster|attendance|gradebook)$/.test(path);
}
