export interface DialogueOption {
  label: string;
  primary?: boolean;
  onSelect: () => void;
}

export interface DialogueSpec {
  speaker: string;
  pages: string[];
  options?: DialogueOption[];
  onClose?: () => void;
}

export interface DialogueUIHandle {
  open: (spec: DialogueSpec) => void;
  close: () => void;
  isOpen: () => boolean;
  dispose: () => void;
}

export function mountDialogueUI(
  container: HTMLElement,
  onVisibilityChange?: (open: boolean) => void,
  onUiClick?: () => void,
): DialogueUIHandle {
  const backdrop = document.createElement('div');
  backdrop.className = 'dialogue-backdrop';
  backdrop.style.display = 'none';

  const box = document.createElement('div');
  box.className = 'dialogue-box';

  const header = document.createElement('div');
  header.className = 'dialogue-head';
  const speakerEl = document.createElement('div');
  speakerEl.className = 'dialogue-speaker';
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'dialogue-close';
  closeBtn.textContent = '×';
  closeBtn.setAttribute('aria-label', '关闭对话');
  header.append(speakerEl, closeBtn);

  const textEl = document.createElement('div');
  textEl.className = 'dialogue-text';

  const footer = document.createElement('div');
  footer.className = 'dialogue-footer';
  const optionsRow = document.createElement('div');
  optionsRow.className = 'dialogue-options';
  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'dialogue-next-btn';
  footer.append(optionsRow, nextBtn);

  box.append(header, textEl, footer);
  backdrop.appendChild(box);
  container.appendChild(backdrop);

  let activeSpec: DialogueSpec | null = null;
  let pageIndex = 0;

  const setOpenState = (open: boolean) => {
    backdrop.style.display = open ? 'flex' : 'none';
    onVisibilityChange?.(open);
  };

  const close = (fireCallback = true) => {
    if (!activeSpec) return;
    const prev = activeSpec;
    activeSpec = null;
    pageIndex = 0;
    setOpenState(false);
    if (fireCallback) {
      prev.onClose?.();
    }
  };

  const renderPage = () => {
    if (!activeSpec) return;
    speakerEl.textContent = activeSpec.speaker;
    const pages = activeSpec.pages.length > 0 ? activeSpec.pages : [''];
    const isLast = pageIndex >= pages.length - 1;
    textEl.textContent = pages[pageIndex] ?? '';

    optionsRow.innerHTML = '';
    if (isLast && activeSpec.options && activeSpec.options.length > 0) {
      nextBtn.style.display = 'none';
      for (const opt of activeSpec.options) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `tactical-btn${opt.primary ? ' tactical-btn-primary' : ''}`;
        btn.textContent = opt.label;
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          onUiClick?.();
          close(false);
          opt.onSelect();
        });
        optionsRow.appendChild(btn);
      }
    } else {
      nextBtn.style.display = 'inline-flex';
      nextBtn.textContent = isLast ? '知道了' : `继续 ▸ (${pageIndex + 1}/${pages.length})`;
    }
  };

  const advance = () => {
    if (!activeSpec) return;
    const pages = activeSpec.pages;
    if (pageIndex < pages.length - 1) {
      pageIndex += 1;
      renderPage();
    } else if (!activeSpec.options || activeSpec.options.length === 0) {
      close(true);
    }
  };

  const onBackdropClick = (e: MouseEvent) => {
    if (e.target === backdrop) {
      onUiClick?.();
      close(true);
    }
  };

  const onBoxClick = () => {
    if (!activeSpec) return;
    const isLast = pageIndex >= activeSpec.pages.length - 1;
    if (!isLast) {
      onUiClick?.();
      advance();
    }
  };

  const onCloseClick = (e: MouseEvent) => {
    e.stopPropagation();
    onUiClick?.();
    close(true);
  };

  const onNextClick = (e: MouseEvent) => {
    e.stopPropagation();
    onUiClick?.();
    advance();
  };

  backdrop.addEventListener('click', onBackdropClick);
  box.addEventListener('click', onBoxClick);
  closeBtn.addEventListener('click', onCloseClick);
  nextBtn.addEventListener('click', onNextClick);

  return {
    open(spec: DialogueSpec) {
      activeSpec = spec;
      pageIndex = 0;
      renderPage();
      setOpenState(true);
    },
    close() {
      close(true);
    },
    isOpen() {
      return activeSpec !== null;
    },
    dispose() {
      backdrop.removeEventListener('click', onBackdropClick);
      box.removeEventListener('click', onBoxClick);
      closeBtn.removeEventListener('click', onCloseClick);
      nextBtn.removeEventListener('click', onNextClick);
      backdrop.remove();
    },
  };
}
