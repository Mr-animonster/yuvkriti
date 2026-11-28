import { INTRO_TOTAL_MS, INTRO_WORD_MS, INTRO_FADE_MS, type IntroCard } from "@/lib/intro-story";
import type { PartnerRole } from "@/lib/love-story-types";
import { drawWeddingObstacle, type WeddingArtPalette } from "@/components/wedding-track-art";

export interface IntroPalette extends WeddingArtPalette { cinemaBlack: string; cinemaClear: string }
export type IntroPose = "still" | "prepare" | "ready";

function wrapped(ctx: CanvasRenderingContext2D, text: string, max: number) {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    if (line && ctx.measureText(`${line} ${word}`).width > max) { lines.push(line); line = word; }
    else line += `${line ? " " : ""}${word}`;
  }
  if (line) lines.push(line);
  return lines;
}

export function drawIntroScene(
  ctx: CanvasRenderingContext2D, card: IntroCard, elapsed: number, totalElapsed: number,
  background: HTMLImageElement, p: IntroPalette,
  character: (role: PartnerRole, x: number, y: number, pose: IntroPose) => void,
  mandap: (x: number, y: number) => void, reducedMotion: boolean,
) {
  ctx.save();
  ctx.fillStyle = p.maroon; ctx.fillRect(0, 0, 1920, 1080);
  const zoom = reducedMotion ? 1 : 1 + Math.min(totalElapsed / INTRO_TOTAL_MS, 1) * 0.055;
  ctx.translate(960, 540); ctx.scale(zoom, zoom); ctx.translate(-960, -540);
  if (card.scene === "obstacles" && !reducedMotion && elapsed < 1500 && elapsed % 430 < 150) ctx.translate(Math.sin(elapsed * 0.12) * 5, 0);
  if (background.complete && background.naturalWidth) ctx.drawImage(background, 0, 0, 1920, 1080);
  ctx.fillStyle = p.cinemaBlack; ctx.globalAlpha = 0.24; ctx.fillRect(0, 0, 1920, 1080); ctx.globalAlpha = 1;

  ctx.save(); ctx.shadowColor = p.gold; ctx.shadowBlur = 35 + (reducedMotion ? 0 : Math.sin(totalElapsed / 450) * 10);
  mandap(1580, 755); ctx.restore();
  ctx.fillStyle = p.maroon; ctx.strokeStyle = p.gold; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(1470, 390, 220, 58, 28); ctx.fill(); ctx.stroke();
  ctx.fillStyle = p.cream; ctx.textAlign = "center"; ctx.font = '800 30px "DM Sans", sans-serif'; ctx.fillText("MUHURAT", 1580, 429);

  const pose = card.scene === "ready" ? "ready" : card.scene === "couple" ? "prepare" : "still";
  character("bride", 270, 770, pose); character("groom", 445, 770, pose);

  if (card.scene === "pandit") {
    ctx.save(); ctx.translate(1260, 740);
    ctx.fillStyle = p.cream; ctx.beginPath(); ctx.moveTo(-65, 0); ctx.lineTo(-40, -135); ctx.lineTo(40, -135); ctx.lineTo(65, 0); ctx.fill();
    ctx.strokeStyle = p.marigold; ctx.lineWidth = 18; ctx.beginPath(); ctx.moveTo(-25,-122); ctx.lineTo(-22,-25); ctx.moveTo(25,-122); ctx.lineTo(22,-25); ctx.stroke();
    ctx.fillStyle = p.skin; ctx.beginPath(); ctx.arc(0,-177,43,0,Math.PI*2); ctx.fill();
    ctx.strokeStyle = p.maroon; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(-17,-180,13,0,Math.PI*2); ctx.moveTo(30,-180); ctx.arc(17,-180,13,0,Math.PI*2); ctx.stroke();
    ctx.strokeStyle = p.brideRed; ctx.beginPath(); ctx.moveTo(0,-205); ctx.lineTo(0,-189); ctx.stroke();
    ctx.strokeStyle = p.skin; ctx.lineWidth = 16; ctx.beginPath(); ctx.moveTo(35,-125); ctx.lineTo(74,-85); ctx.lineTo(25,-90); ctx.stroke();
    ctx.fillStyle = p.gold; ctx.beginPath(); ctx.arc(26,-90,12,0,Math.PI*2); ctx.fill();
    ctx.restore();
    // Enlarged watch face makes the running clock readable from the hall.
    ctx.save(); ctx.translate(1130, 510); ctx.fillStyle = p.cream; ctx.strokeStyle = p.gold; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(0,0,66,0,Math.PI*2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = p.maroon; ctx.lineWidth = 4;
    for (let i=0;i<12;i++) { const a=i*Math.PI/6; ctx.beginPath(); ctx.moveTo(Math.sin(a)*52,-Math.cos(a)*52); ctx.lineTo(Math.sin(a)*59,-Math.cos(a)*59); ctx.stroke(); }
    const angle = reducedMotion ? 1 : elapsed / 400;
    ctx.beginPath(); ctx.moveTo(-20,0); ctx.lineTo(0,0); ctx.lineTo(Math.sin(angle)*45,-Math.cos(angle)*45); ctx.stroke(); ctx.restore();
  }
  if (card.scene === "obstacles") {
    [0,1,3,4].forEach((kind, index) => {
      const local = elapsed - index * 430;
      if (local < 0) return;
      ctx.save(); const pop = reducedMotion ? 1 : Math.min(1, local / 220);
      const x=700+index*210; ctx.translate(x,755); ctx.scale(pop,pop);
      if (!reducedMotion && local < 180) ctx.translate(Math.sin(local*0.12)*6,0);
      const silhouette = { ...p, cream:p.cinemaBlack, maroon:p.cinemaBlack, skin:p.cinemaBlack, brideRed:p.cinemaBlack, foreground:p.cinemaBlack, marigold:p.cinemaBlack, gold:p.gold };
      drawWeddingObstacle(ctx, kind as 0 | 1 | 3 | 4, 0, 0, elapsed, silhouette, 1.25);
      ctx.restore();
    });
  }
  if (card.scene === "ready") {
    ctx.strokeStyle=p.gold; ctx.lineWidth=8; ctx.beginPath(); ctx.moveTo(540,790); ctx.lineTo(670,670); ctx.stroke();
    ctx.save(); ctx.shadowColor=p.gold; ctx.shadowBlur=reducedMotion?15:25+Math.sin(elapsed/170)*18;
    ctx.fillStyle=p.cream; ctx.font='900 72px "DM Sans", sans-serif'; ctx.fillText("READY?",960,690); ctx.restore();
  }
  ctx.restore();

  ctx.save();
  const vignette=ctx.createRadialGradient(960,560,250,960,560,1150); vignette.addColorStop(0,p.cinemaClear); vignette.addColorStop(1,p.cinemaBlack);
  ctx.globalAlpha=0.78; ctx.fillStyle=vignette; ctx.fillRect(0,0,1920,1080); ctx.globalAlpha=1;
  ctx.fillStyle=p.cinemaBlack; ctx.fillRect(0,0,1920,96); ctx.fillRect(0,984,1920,96);
  // Entire card fades at the boundary; the type-on itself uses stable full-text line breaks.
  ctx.globalAlpha=Math.min(1,elapsed/INTRO_FADE_MS,(card.durationMs-elapsed)/INTRO_FADE_MS);
  const words=card.hinglish.split(" ");
  const visible=reducedMotion?words.length:Math.min(words.length,Math.floor(elapsed/INTRO_WORD_MS)+1);
  ctx.font='800 64px "DM Sans", sans-serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
  const lines=wrapped(ctx,card.hinglish,1650); let consumed=0;
  lines.forEach((line,i)=>{
    const count=line.split(" ").length;
    const shown=line.split(" ").slice(0,Math.max(0,visible-consumed)).join(" "); consumed+=count;
    const y=205+i*80;
    ctx.strokeStyle=p.gold; ctx.lineWidth=2.5; ctx.fillStyle=p.cream; ctx.shadowColor=p.cinemaBlack; ctx.shadowBlur=10;
    ctx.strokeText(shown,960,y); ctx.fillText(shown,960,y);
  });
  ctx.font='500 32px "DM Sans", sans-serif'; ctx.fillStyle=p.cream;
  wrapped(ctx,card.english,1600).forEach((line,i)=>ctx.fillText(line,960,205+lines.length*80+24+i*40));
  ctx.globalAlpha = 1 - Math.min(1, elapsed / INTRO_FADE_MS, (card.durationMs - elapsed) / INTRO_FADE_MS);
  ctx.fillStyle = p.cinemaBlack; ctx.fillRect(0, 0, 1920, 1080);
  ctx.restore();
}