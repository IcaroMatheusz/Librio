import { useEffect, useRef } from "react";

/**
 * Rolagem automática: desce a página alguns pixels por quadro, na velocidade
 * escolhida, e para sozinha no fim. Rolar com a roda no meio do caminho só
 * muda de onde ela continua.
 */
export function useAutoScroll(
  target: () => HTMLElement | null | undefined,
  speed: number,
  playing: boolean,
  onEnd: () => void,
) {
  const latest = useRef({ target, speed, onEnd });
  useEffect(() => {
    latest.current = { target, speed, onEnd };
  });

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let last = performance.now();
    let carry = 0;
    const tick = (now: number) => {
      const { target, speed, onEnd } = latest.current;
      const element = target();
      // Uma aba escondida não deve pular um capítulo inteiro de uma vez.
      const elapsed = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (element) {
        carry += speed * elapsed;
        const step = Math.floor(carry);
        if (step > 0) {
          carry -= step;
          element.scrollTop += step;
        }
        if (element.scrollTop + element.clientHeight >= element.scrollHeight - 1) {
          onEnd();
          return;
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing]);
}
