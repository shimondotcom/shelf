import { useEffect, useRef, useState } from "react";
import { Play, Volume2 } from "lucide-react";
import { lang, t } from "@/i18n";

// Only the addresses of the files are loaded here, not the files themselves.
const FILES = import.meta.glob("@/assets/video/*", { eager: true, query: "?url", import: "default" });

// Every language has its own picture, with the speech bubbles, Dewey's chat and the signs translated
// (Hebrew and Arabic run from right to left). The voice and the music are the same in all of them.
const inEnglish = lang === "en";
const file = (end) => FILES[`/src/assets/video/shelf${inEnglish ? "" : `-${lang}`}${end}`];
// A small picture from its first seconds, for a card that opens it.
export const CARD = file("-card.jpg");

// What the voice says, and when (seconds). The voice is only in English, so everyone else reads this as
// subtitles. If the video is made again, the times have to follow it.
const LINES = [
  [0.7, 2.8, t("Ever lent a book to a friend?")],
  [3.0, 5.4, t("“I'll bring it right back,” they said.")],
  [6.6, 9.6, t("And then they forgot.")],
  [10.5, 12.6, t("Buying another one adds up.")],
  [12.8, 15.1, t("And some won't even ship to you.")],
  [15.6, 19.7, t("But your friends have shelves full of books you'd love.")],
  [20.1, 22.5, t("That's why there's Shelf.")],
  [22.8, 25.8, t("Lend and borrow books with your friends."), { inPicture: true }],
  [26.7, 28.8, t("Just text Dewey, our librarian.")],
  [28.9, 31.9, t("He's on WhatsApp, so there's no app to download.")],
  [32.0, 35.5, t("Send him a photo, and your books are on your shelf.")],
  [36.6, 37.85, t("Want something to read?")],
  [37.9, 43.3, t("Dewey finds the friend who has it, and asks them for you.")],
  [43.4, 44.9, t("It's free with friends.")],
  [45.2, 49.2, t("When a book is due, Dewey sends the reminder, so you don't have to.")],
  [49.5, 52.7, t("And your book comes home.")],
  [54.2, 57.6, t("Shelf. Your friends' books, one tap away.")],
  [57.75, 59.9, t("Text Dewey, and say hi.")],
];

const keepStill = () => navigator.connection?.saveData === true || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function addSubtitles(video) {
  if (video.textTracks.length || !window.VTTCue) return;
  const track = video.addTextTrack("subtitles", t("Subtitles"), lang);
  for (const [from, to, text, { inPicture } = {}] of LINES) {
    if (inPicture && !inEnglish) continue; // the translated picture says the same words there, where the subtitle would cover them
    // They end at 80% of the picture's height, above the button and the player's controls.
    track.addCue(Object.assign(new VTTCue(from, to, text), { snapToLines: false, line: 80, lineAlign: "end" }));
  }
  track.mode = inEnglish ? "disabled" : "showing"; // in English they can be turned on in the player
}

// The homepage's picture: it plays silently until someone asks to hear it. withSound is for people
// who came to watch it (/watch, or its card on the page of books): it starts with sound, or waits for a tap where the browser wants one.
export default function ShelfVideo({ withSound = false }) {
  const ref = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [still] = useState(keepStill);

  useEffect(() => {
    addSubtitles(ref.current);
    if (withSound) ref.current.play().then(() => setPlaying(true), () => {});
    else if (!still) ref.current.play().catch(() => {});
  }, [still, withSound]);

  const watch = () => {
    const video = ref.current;
    if (!withSound) video.src = file(".mp4");
    video.muted = false;
    video.loop = false;
    video.play().catch(() => {});
    setPlaying(true);
    video.focus({ preventScroll: true });
  };

  return (
    // As wide as the screen's height allows, so the whole page still fits without scrolling.
    <div className="relative w-full max-w-[min(38rem,68svh)] [@media(max-height:760px)]:max-w-[48svh]">
      <video
        ref={ref}
        className="shelf-video block w-full aspect-video rounded-2xl bg-secondary shadow-xl shadow-primary/10"
        src={file(withSound ? ".mp4" : "-preview.mp4")}
        poster={file("-poster.jpg")}
        muted={!playing && !withSound}
        loop={!playing && !withSound}
        controls={playing}
        preload={withSound ? "metadata" : still ? "none" : "auto"}
        playsInline
        aria-label={t("Video: how Shelf works")}
      />
      {!playing && withSound && (
        <button type="button" onClick={watch} aria-label={t("Play")} className="absolute inset-0 rounded-2xl flex items-center justify-center">
          <span className="w-20 h-20 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow-lg">
            <Play className="w-9 h-9 translate-x-0.5 fill-current" />
          </span>
        </button>
      )}
      {!playing && !withSound && (
        <button type="button" onClick={watch} className="group absolute inset-0 rounded-2xl">
          <span className="absolute inset-x-0 -bottom-5 mx-auto w-fit inline-flex items-center gap-2 h-10 px-5 rounded-full border border-border bg-card text-sm font-medium whitespace-nowrap shadow-md transition-colors group-hover:bg-accent">
            <Volume2 className="w-4 h-4 text-primary" /> {t("Watch with sound")}
          </span>
        </button>
      )}
    </div>
  );
}
