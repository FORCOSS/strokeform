import { readFileSync, writeFileSync } from "node:fs";
const read = (path) => readFileSync(path, "utf8");
writeFileSync(
  "dist/playground.html",
  read("web/index.html")
    .replace("/*STYLE*/", () => read("web/style.css"))
    .replace("/*APP*/", () =>
      read("dist/app.js").replaceAll("</script", "<\\/script"),
    ),
);
