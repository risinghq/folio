import "./site.css";

const words = {
  en: { add: "Add one", count: "count" },
  es: { add: "Sumar uno", count: "total" },
};

export default function Counter(props: { lang: string }) {
  const text = props.lang === "es" ? words.es : words.en;
  let count = 0;
  const root = document.createElement("div");
  root.className = "demo";
  const label = document.createElement("span");
  label.className = "label";
  const button = document.createElement("button");
  button.className = "btn btn-sm";
  button.type = "button";
  button.textContent = text.add;
  const show = () => (label.textContent = `${text.count}: ${count}`);
  button.addEventListener("click", () => {
    count += 1;
    show();
  });
  show();
  root.append(button, label);
  return root;
}
