import { decifra } from "./decifra.mjs";

const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));
const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const nomeMese = (m) => MESI[+m.slice(5, 7) - 1] + " " + m.slice(0, 4);
const corto = (m) => MESI[+m.slice(5, 7) - 1].slice(0, 3);
const giorno = (d) => +d.slice(8, 10) + " " + MESI[+d.slice(5, 7) - 1] + " " + d.slice(0, 4);
// Migliaia col punto anche a 4 cifre (Intl in italiano scrive «4549»).
const punti = (s) => s.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const e0 = { format: (v) => (v < 0 ? "−" : "") + punti(String(Math.abs(Math.round(v)))) };
const e2 = { format: (v) => { const [i, d] = Math.abs(v).toFixed(2).split("."); return (v < 0 ? "−" : "") + punti(i) + "," + d; } };
const num = (v) => (v === null || v === undefined || v === "" || Number.isNaN(+v) ? null : +v);
const fmt = (v, t) => {
  v = num(v);
  if (v === null) return "—";
  if (t === "int") return e0.format(Math.round(v));
  if (t === "pct") return Math.round(v) + "%";
  if (t === "eur2") return e2.format(v) + "\u00a0€";
  return e0.format(Math.round(v)) + "\u00a0€";
};
const FORMATI = { notti_vendute: "int", occupazione_pct: "pct", manca_voci: "int" };
const vero = (v) => v === true || v === "true";
const el = (tag, testo, cls) => { const x = document.createElement(tag); if (testo !== undefined) x.textContent = testo; if (cls) x.className = cls; return x; };
const cella = (tr, testo, cls) => tr.appendChild(el("td", testo, cls));
const metaVal = (ds, label) => { const m = (ds.meta || []).find((x) => x.label === label); return m ? m.value : null; };

let D = null;
let meseScelto = null;

// --- accesso ---
$("#mostra").addEventListener("click", () => {
  const p = $("#password"); const vedi = p.type === "password";
  p.type = vedi ? "text" : "password";
  $("#mostra").textContent = vedi ? "Nascondi" : "Mostra";
  $("#mostra").setAttribute("aria-pressed", String(vedi));
});

$("#form-password").addEventListener("submit", async (e) => {
  e.preventDefault();
  const err = $("#errore"); const btn = $("#apri");
  err.hidden = true; btn.disabled = true; btn.textContent = "Apro…";
  try {
    const r = await fetch("data.enc?t=" + Date.now(), { cache: "no-store" });
    if (!r.ok) throw new Error("rete");
    const pacchetto = await r.json();
    let testo;
    try { testo = await decifra(pacchetto, $("#password").value); }
    catch { throw new Error("password"); }
    D = JSON.parse(testo);
    $("#password").value = "";
    $("#blocco").hidden = true;
    $("#contenuto").hidden = false;
    disegna();
  } catch (x) {
    err.textContent = x.message === "password" ? "Password sbagliata." : "Non riesco a scaricare i dati: riprova tra poco.";
    err.hidden = false;
  } finally {
    btn.disabled = false; btn.textContent = "Apri";
  }
});

$("#esci").addEventListener("click", () => {
  D = null; meseScelto = null;
  $("#contenuto").hidden = true;
  $("#blocco").hidden = false;
  $("#password").focus();
});

// --- disegno ---
function rigaMese() {
  const righe = D.mesi.rows;
  if (!righe.length) return null;
  if (!meseScelto || !righe.some((r) => r.mese === meseScelto)) {
    const chiusi = righe.filter((r) => !vero(r.in_corso));
    meseScelto = (chiusi.length ? chiusi[chiusi.length - 1] : righe[righe.length - 1]).mese;
  }
  return righe.find((r) => r.mese === meseScelto);
}

function disegna() {
  const sel = $("#mese");
  sel.replaceChildren(...D.mesi.rows.slice().reverse().map((r) => new Option(nomeMese(r.mese) + (vero(r.in_corso) ? " (in corso)" : ""), r.mese)));
  rigaMese();
  sel.value = meseScelto || "";
  sel.onchange = () => { meseScelto = sel.value; disegnaMese(); };
  disegnaMese();
  disegnaAccantonare();
  disegnaCassa();
  disegnaCopertura();
  disegnaGrafico();
  disegnaMinimi();
  disegnaTassa();
  disegnaMancanti();
  const agg = metaVal(D.mesi, "Aggiornato");
  $("#aggiornato").textContent = agg ? String(agg).replace("T", " alle ").slice(0, 24) : "—";
}

function disegnaMese() {
  const r = rigaMese();
  $$("[data-v]").forEach((x) => {
    const k = x.dataset.v;
    const tetto = r && x.dataset.tetto && num(r.manca_voci) > 0 ? x.dataset.tetto : "";
    x.textContent = !r ? "—" : k === "mnome" ? nomeMese(r.mese) : tetto + fmt(r[k], FORMATI[k]);
  });
  const motivi = [];
  if (r && num(r.manca_voci) > 0) motivi.push(r.manca_voci + " voci di costo senza documento né stima");
  if (r && num(r.senza_importo) > 0) motivi.push(r.senza_importo + " prenotazioni senza importo su eviivo");
  if (r && num(r.notti_doppie) > 0) motivi.push(r.notti_doppie + " notti con due prenotazioni sulla stessa camera");
  $("#motivi-aperto").textContent = motivi.length ? motivi.join(" · ") + ": i conti sono parziali." : "Manca ancora qualcosa: guarda «Cosa manca».";
  const stato = !r ? "" : vero(r.in_corso) ? "corso" : vero(r.completo) ? "ok" : "ko";
  $$("[data-stato]").forEach((x) => { x.hidden = x.dataset.stato !== stato; });
  const comm = !r ? "" : vero(r.commissioni_reali) ? "reali" : "stimate";
  $$("[data-comm]").forEach((x) => { x.hidden = x.dataset.comm !== comm; });

  const voci = D.voci.rows.filter((v) => v.mese === meseScelto);
  $("#voci").replaceChildren(...voci.map((v) => {
    const tr = el("tr");
    cella(tr, v.nome); cella(tr, v.categoria);
    cella(tr, vero(v.manca) ? "—" : fmt(v.totale), "n");
    const reale = num(v.reale) > 0, stima = num(v.stimato) > 0;
    const [cls, t] = vero(v.manca) ? ["bad", "manca"] : reale && stima ? ["warn", "documento e stima"] : stima ? ["warn", "stima"] : reale ? ["ok", "documento"] : ["", "zero"];
    cella(tr, "").appendChild(el("span", t, "tag " + cls));
    cella(tr, v.fonti || "", "nota");
    return tr;
  }));

  const anno = (meseScelto || "").slice(0, 4);
  const tot = D.mesi.rows.filter((m) => m.mese.startsWith(anno)).reduce((a, m) => {
    a.lordo += +m.lordo || 0; a.ced += +m.resta_cedolare || 0; a.irpef += +m.resta_irpef || 0; return a;
  }, { lordo: 0, ced: 0, irpef: 0 });
  $("#anno-nome").textContent = anno || "—";
  $("#anno-lordo").textContent = fmt(tot.lordo);
  $("#anno-ced").textContent = fmt(tot.ced);
  $("#anno-irpef").textContent = fmt(tot.irpef);
}

function disegnaAccantonare() {
  const righe = D.accantonare.rows;
  $("#acc-data").textContent = righe.length && righe[0].fino_al ? giorno(String(righe[0].fino_al)) : "—";
  const n = righe.length ? num(righe[0].voci_mancanti) || 0 : 0;
  $("#acc-parziale").hidden = n === 0;
  $("#acc-n").textContent = String(n);
  $("#acc").replaceChildren(...righe.map((r) => {
    const tr = el("tr", undefined, /^(Totale|Puoi)/.test(r.riga) ? "tot" : "");
    const pre = n === 0 ? "" : /^Puoi/.test(r.riga) ? "≤ " : /^(Totale|Spese)/.test(r.riga) ? "≥ " : "";
    cella(tr, r.riga); cella(tr, pre + fmt(r.cedolare), "n"); cella(tr, pre + fmt(r.irpef), "n"); cella(tr, r.nota || "", "nota");
    return tr;
  }));
}

// 17/12 (Francesco): la fattura Booking di un mese si paga il mese dopo, quindi il mese prossimo escono
// i suoi costi più le commissioni di questo mese.
function disegnaCassa() {
  const [ora, dopo] = D.copertura.rows;
  if (!dopo) return;
  const nome = (m) => MESI[+m.slice(5, 7) - 1];
  const n = num(dopo.voci_mancanti) || 0;
  const pre = n > 0 ? "≥ " : "";
  $("#cassa-mese").textContent = nome(dopo.mese);
  $("#cassa-parziale").hidden = n === 0;
  $("#cassa-n").textContent = String(n);
  const riga = (testo, valore, nota, cls) => {
    const tr = el("tr", undefined, cls || "");
    cella(tr, testo); cella(tr, valore, "n"); cella(tr, nota || "", "nota");
    return tr;
  };
  const fattura = vero(dopo.commissioni_mese_prima_reali) ? "dalla fattura" : "stima, finché non arriva la fattura del 3";
  $("#cassa").replaceChildren(
    riga("Costi di " + nome(dopo.mese), pre + fmt(dopo.costi), "affitto, condominio, pulizie, biancheria e le altre spese"),
    riga("Commissioni Booking di " + nome(ora.mese), fmt(dopo.commissioni_mese_prima), "si pagano a " + nome(dopo.mese) + " · " + fattura),
    riga("Escono a " + nome(dopo.mese), pre + fmt(dopo.uscite), "", "tot"),
    riga("Già prenotato per " + nome(dopo.mese), fmt(dopo.lordo_in_calendario),
         fmt(dopo.notti_vendute, "int") + " notti, prima di commissioni e tasse"),
  );
  $("#cassa-dopo").textContent = "Le commissioni Booking di " + nome(dopo.mese) + " sono già " + fmt(dopo.commissioni) +
    " e crescono a ogni prenotazione: le paghi a " + nome(D.copertura.rows[2] ? D.copertura.rows[2].mese : dopo.mese) + ".";
}

function disegnaCopertura() {
  const c = metaVal(D.copertura, "Cuscinetto");
  $("#cuscinetto").textContent = c === null ? "—" : String(c);
  $("#cop-senza").hidden = !D.copertura.rows.some((r) => num(r.voci_mancanti) > 0 || !(num(r.costi) > 0));
  $("#cop").replaceChildren(...D.copertura.rows.map((r) => {
    const tr = el("tr");
    const parziale = num(r.voci_mancanti) > 0;
    const pre = parziale ? "≥ " : "";
    cella(tr, nomeMese(r.mese)); cella(tr, pre + fmt(r.costi), "n"); cella(tr, fmt(r.commissioni), "n");
    cella(tr, pre + fmt(r.obiettivo), "n"); cella(tr, fmt(r.incasso_in_calendario), "n");
    const pct = parziale ? null : num(r.copertura_pct);
    cella(tr, pct === null ? "—" : pct + "%", "n " + (pct === null ? "" : pct >= 100 ? "cop-ok" : "cop-ko"));
    cella(tr, fmt(r.notti_libere, "int"), "n");
    cella(tr, (parziale ? "≥ " : "") + fmt(r.serve_prezzo_ospite), "n");
    return tr;
  }));
}

function disegnaMinimi() {
  const righe = D.minimi.rows;
  $("#min-zero").hidden = righe.every((r) => vero(r.completo));
  $("#min").replaceChildren(...righe.map((r) => {
    const tr = el("tr");
    const pre = vero(r.completo) ? "" : "≥ ";
    cella(tr, r.tipo); cella(tr, fmt(r.persone, "int"), "n");
    ["costo_notte", "pagato_prima", "pagato_cedolare", "pc_cedolare"].forEach((k) => cella(tr, pre + fmt(r[k], "eur2"), "n"));
    cella(tr, fmt(r.motore_feriale), "n"); cella(tr, fmt(r.motore_weekend), "n");
    return tr;
  }));
}

function disegnaTassa() {
  $("#tassa").replaceChildren(...D.mesi.rows.slice().reverse().map((r) => {
    const tr = el("tr"); cella(tr, nomeMese(r.mese)); cella(tr, fmt(r.tassa_comune), "n"); return tr;
  }));
}

function disegnaMancanti() {
  const righe = D.mancanti.rows.length ? D.mancanti.rows.map((r) => r.testo) : ["Non manca niente: tutti i mesi sono chiusi."];
  $("#manc").replaceChildren(...righe.map((t) => el("li", t)));
}

// Grafico: barre raggruppate (incassato, commissioni, costi) e linea di quanto resta con la cedolare.
const NS = "http://www.w3.org/2000/svg";
const svgEl = (tag, attr) => { const x = document.createElementNS(NS, tag); for (const k in attr) x.setAttribute(k, attr[k]); return x; };

function disegnaGrafico() {
  const box = $("#grafico");
  const rows = D.mesi.rows.map((r) => ({ mese: r.mese, v: [+r.lordo || 0, +r.commissioni || 0, +r.costi || 0], resta: +r.resta_cedolare || 0 }));
  box.replaceChildren();
  if (!rows.length) { box.textContent = "—"; return; }
  const W = Math.max(300, box.clientWidth || 640), H = 250, m = { t: 10, r: 6, b: 24, l: 40 };
  const lo = Math.min(0, ...rows.map((r) => r.resta));
  const hiRaw = Math.max(1, ...rows.map((r) => Math.max(...r.v, r.resta)));
  const passo = Math.pow(10, Math.floor(Math.log10(hiRaw))) / 2;
  const hi = Math.ceil(hiRaw / passo) * passo;
  const y = (v) => m.t + (H - m.t - m.b) * (1 - (v - lo) / (hi - lo || 1));
  const step = (W - m.l - m.r) / rows.length, bw = step * 0.78, b1 = bw / 3;
  const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Incassato, commissioni, costi e quanto resta con la cedolare, mese per mese" });
  const ntick = 5;
  for (let i = 0; i <= ntick; i++) {
    const v = lo + (hi - lo) * i / ntick, yy = y(v);
    svg.append(svgEl("line", { x1: m.l, x2: W - m.r, y1: yy, y2: yy, class: "griglia" }));
    const t = svgEl("text", { x: m.l - 6, y: yy + 4, "text-anchor": "end" });
    t.textContent = Math.abs(v) < 1 ? "0" : (v / 1000).toLocaleString("it-IT", { maximumFractionDigits: 1 }) + "k";
    svg.append(t);
  }
  const ogni = step < 26 ? 2 : 1;
  rows.forEach((r, i) => {
    const x0 = m.l + i * step + (step - bw) / 2;
    r.v.forEach((v, k) => {
      svg.append(svgEl("rect", { x: x0 + k * b1 + 0.5, width: Math.max(1, b1 - 1), y: y(Math.max(0, v)), height: Math.abs(y(v) - y(0)), fill: `var(--c${k})`, rx: 1.5 }));
    });
    if (i % ogni === 0) {
      const t = svgEl("text", { x: m.l + i * step + step / 2, y: H - 6, "text-anchor": "middle" });
      t.textContent = corto(r.mese); svg.append(t);
    }
  });
  const cx = (i) => m.l + i * step + step / 2;
  svg.append(svgEl("path", { d: rows.map((r, i) => (i ? "L" : "M") + cx(i) + "," + y(r.resta)).join(""), fill: "none", stroke: "var(--c3)", "stroke-width": 2 }));
  rows.forEach((r, i) => svg.append(svgEl("circle", { cx: cx(i), cy: y(r.resta), r: 3, fill: "var(--c3)" })));

  const tip = el("div", undefined, "tip"); tip.hidden = true;
  const mostra = (i, px) => {
    const r = rows[i];
    tip.replaceChildren(el("div", nomeMese(r.mese)));
    tip.firstChild.style.fontWeight = "600";
    [["Incassato", r.v[0]], ["Commissioni", r.v[1]], ["Costi", r.v[2]], ["Ti resta (cedolare)", r.resta]].forEach(([n, v]) => tip.append(el("div", n + ": " + fmt(v))));
    tip.hidden = false;
    const scala = box.clientWidth / W;
    tip.style.left = Math.max(0, Math.min(box.clientWidth - tip.offsetWidth, px + 12)) + "px";
    tip.style.top = m.t * scala + "px";
  };
  rows.forEach((r, i) => {
    const area = svgEl("rect", { x: m.l + i * step, width: step, y: m.t, height: H - m.t - m.b, fill: "transparent" });
    area.addEventListener("pointerenter", (ev) => mostra(i, ev.offsetX));
    area.addEventListener("pointermove", (ev) => mostra(i, ev.offsetX));
    area.addEventListener("pointerleave", () => { tip.hidden = true; });
    svg.append(area);
  });
  box.append(svg, tip);
}

let attesa;
window.addEventListener("resize", () => { if (!D) return; clearTimeout(attesa); attesa = setTimeout(disegnaGrafico, 150); });
