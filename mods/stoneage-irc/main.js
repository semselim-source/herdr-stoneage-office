// #ofis: the Stone Age office coworkers' chat, drawn like a classic 90s IRC client window (grey bevels,
// navy title bar, white log with colored nicks, nick list on the right). Read-only: the lines come from the
// stoneage mod (shared "stoneage.irc"); nothing typed here goes anywhere.
import { View, div } from "gpui-kit";
import { shared, props, closeOverlay } from "herdr";

const COLORS = { Patron: "#a3161d", "Şef": "#c0392b", Kodcu: "#2c3e9e", Yerli: "#1e8449", Kaya: "#b9770e", "Çakıl": "#7d3c98",
  Kurye: "#566573", Dino: "#16a085", "Tüylü": "#d35400", "Kıvılcım": "#e67e22", Tosbi: "#6b8e23", Pteri: "#c0392b", Mangal: "#a04000" };
const NICK = { patron: "Patron", sef: "Şef", kodcu: "Kodcu", yerli: "Yerli", kaya: "Kaya", cakil: "Çakıl", courier: "Kurye", cat: "Dino", mammoth: "Tüylü", baby: "Kıvılcım", tortoise: "Tosbi", bird: "Pteri", grill: "Mangal" };
const bevel = (el, up = true) => el.border_1().border_color(up ? "#808080" : "#ffffff");

export default class Irc extends View {
  render() {
    const data = shared("stoneage.irc") ?? { log: [], nicks: [] };
    const log = (data.log ?? []).slice(-60);
    const nicks = [...(data.nicks ?? [])].sort((a, b) => "@%+".indexOf(a[0]) - "@%+".indexOf(b[0]));
    const line = (l, i) => {
      const nick = NICK[l.who] ?? l.who;
      const time = div().text_color("#808080").child(`[${l.time}]`);
      if (l.kind === "join" || l.kind === "part")
        return div().id(`l${i}`).flex().gap(6).child(time).child(div().flex_1().text_color(l.kind === "join" ? "#009300" : "#7f0000").child(l.text));
      if (l.kind === "notice") // lab events (stoneage labevents.js): -lab- in green (good news) or dark red
        return div().id(`l${i}`).flex().gap(6).child(time).child(div().flex_1().text_color(l.good ? "#009300" : "#7f0000").child(`-${l.who}- ${l.text}`));
      if (l.kind === "action")
        return div().id(`l${i}`).flex().gap(6).child(time).child(div().flex_1().text_color("#9c009c").child(`* ${nick} ${l.text.slice(4)}`));
      return div().id(`l${i}`).flex().gap(6).child(time)
        .child(div().font_bold().text_color(COLORS[nick] ?? "#000000").child(`<${nick}>`))
        .child(div().flex_1().text_color("#000000").child(l.text));
    };
    return div().id("irc").size_full().flex().flex_col().bg("#c0c0c0").text_size(12)
      .child(div().id("title").h(22).px(6).flex().items_center().justify_between().bg("#000080").text_color("#ffffff").font_bold()
        .child("#ofis — Taş Devri Ofisi  [+nt]")
        .child(div().id("x").px(5).bg("#c0c0c0").text_color("#000000").border_1().border_color("#404040").cursor_pointer()
          .on_click(() => closeOverlay(props().overlay)).child("×")))
      .child(div().id("topic").px(6).py(2).bg("#ffffff").text_color("#000080").text_size(11).border_1().border_color("#808080")
        .child("Konu: ofis içi sohbet · sadece eğlence · gerçek işlere dokunulmaz · kıdem: @ op, % yarı-op, + ses"))
      .child(div().id("body").flex_1().flex().gap(3).p(3)
        .child(bevel(div().id("log").flex_1().bg("#ffffff").p(5).flex().flex_col().justify_end().overflow_hidden().gap(1))
          .children(log.length ? log.map(line) : [div().text_color("#808080").child("*** Henüz kimse konuşmadı…")]))
        .child(bevel(div().id("nicks").w(110).bg("#ffffff").p(5).flex().flex_col().gap(1))
          .children(nicks.map((n, i) => div().id(`n${i}`).text_color(COLORS[n.replace(/^[@%+]/, "")] ?? "#000000").child(n)))))
      .child(div().id("input").mx(3).mb(3).h(20).px(5).flex().items_center().bg("#ffffff").border_1().border_color("#808080")
        .text_color("#808080").text_size(11).child("(salt okunur: karakterler kendi aralarında konuşuyor)"));
  }
}
