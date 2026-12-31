import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  ArchiveItem,
  Category,
  GameStatus,
  ItemCharacter,
  ViewSettings,
  getMediaStatus,
  isPlannedItem,
  isOngoingItem,
  CustomBadge,
  getBadgeColorOption,
} from '../types';
import {
  X,
  Pencil,
  Star,
  Calendar,
  Clock,
  Trophy,
  Tv,
  Bookmark,
  BookmarkCheck,
  PauseCircle,
  Building2,
  Clapperboard,
  Users,
  Gamepad2,
  Tags,
  Check,
  CheckCircle2,
  Play,
  Layers,
  Library,
  BookOpen,
  Quote,
  PenTool,
  Globe,
} from 'lucide-react';
import { MEDIA_COLORS, GAME_COLORS, BOOK_COLORS } from '../data/initialData';
import { FollowBadge, getFollowColor, getFollowModel, RatingBadgeIcon } from './FollowIndicatorIcon';
import { resolveGitHubImage, getGitHubSyncConfig } from '../utils/githubSync';

// Resolving character thumbnail with zero-latency IndexedDB & GitHub fallback
const CharacterThumbnail: React.FC<{
  character: ItemCharacter;
}> = ({ character }) => {
  const [src, setSrc] = useState<string | null>(() => {
    if (character.image && !character.image.startsWith('images/') && !character.image.startsWith('characters/')) {
      return character.image;
    }
    return null;
  });

  useEffect(() => {
    if (character.image && !character.image.startsWith('images/') && !character.image.startsWith('characters/')) {
      setSrc(character.image);
      return;
    }

    const targetPath = character.fileName || character.image;
    if (!targetPath) {
      setSrc(null);
      return;
    }

    let isMounted = true;
    const cfg = getGitHubSyncConfig();
    resolveGitHubImage(targetPath, cfg)
      .then((url) => {
        if (isMounted && url) {
          setSrc(url);
        }
      })
      .catch(() => {});

    return () => {
      isMounted = false;
    };
  }, [character.image, character.fileName]);

  if (src) {
    return (
      <img
        src={src}
        alt={character.name}
        className="w-8 h-8 rounded-md object-cover border border-white/20 bg-black/40 hover:border-sky-400/50"
        onError={() => setSrc(null)}
      />
    );
  }

  return (
    <div className="w-8 h-8 rounded-md border border-white/10 bg-white/[0.04] flex items-center justify-center">
      <Users className="w-4 h-4 text-slate-400" />
    </div>
  );
};

// Resolving character lightbox image
const CharacterLightboxImage: React.FC<{
  character: ItemCharacter;
}> = ({ character }) => {
  const [src, setSrc] = useState<string | null>(() => {
    if (character.image && !character.image.startsWith('images/') && !character.image.startsWith('characters/')) {
      return character.image;
    }
    return null;
  });

  useEffect(() => {
    if (character.image && !character.image.startsWith('images/') && !character.image.startsWith('characters/')) {
      setSrc(character.image);
      return;
    }

    const targetPath = character.fileName || character.image;
    if (!targetPath) {
      setSrc(null);
      return;
    }

    let isMounted = true;
    const cfg = getGitHubSyncConfig();
    resolveGitHubImage(targetPath, cfg)
      .then((url) => {
        if (isMounted && url) {
          setSrc(url);
        }
      })
      .catch(() => {});

    return () => {
      isMounted = false;
    };
  }, [character.image, character.fileName]);

  if (src) {
    return (
      <img
        src={src}
        alt={character.name}
        className="max-w-full max-h-[62vh] w-auto h-auto object-contain rounded-lg pointer-events-none"
        onError={() => setSrc(null)}
      />
    );
  }

  return (
    <div className="w-48 h-48 flex flex-col items-center justify-center text-slate-500 gap-2 p-4">
      <Users className="w-12 h-12 text-slate-500 stroke-[1.5]" />
      <span className="text-xs text-slate-400">Görsel yükleniyor...</span>
    </div>
  );
};

// Safely copy an image to the device clipboard as PNG blob
async function copyImageToClipboard(imageSource?: string): Promise<boolean> {
  if (!imageSource) return false;
  try {
    if (!navigator.clipboard || typeof ClipboardItem === 'undefined') {
      return false;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Image load failed'));
      img.src = imageSource;
    });

    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    ctx.drawImage(img, 0, 0);

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((b) => resolve(b), 'image/png');
    });

    if (!blob) return false;

    await navigator.clipboard.write([
      new ClipboardItem({
        'image/png': blob,
      }),
    ]);
    return true;
  } catch (err) {
    console.warn('Görsel panoya kopyalanamadı:', err);
    return false;
  }
}

interface ImagePreviewModalProps {
  item: ArchiveItem;
  categories?: Category[];
  allItems?: ArchiveItem[];
  allCategories?: Category[];
  viewSettings?: ViewSettings;
  customBadges?: CustomBadge[];
  onEdit?: (item: ArchiveItem) => void;
  onSelectItem?: (item: ArchiveItem) => void;
  onClose: () => void;
  onBadgeClick?: (badge: CustomBadge, item: ArchiveItem) => void;
}

function formatReleaseYear(yr?: number | string): string {
  if (!yr) return '';
  const str = String(yr).trim();
  if (str.endsWith('-') || str.endsWith('–') || str.endsWith('—')) {
    const num = str.replace(/[-—–\s]+$/, '');
    return `${num}–`;
  }
  if (str.includes('-') || str.includes('–') || str.includes('—')) {
    const parts = str.split(/[-—–]/).map((p) => p.trim());
    if (parts[0] && parts[1]) return `${parts[0]}–${parts[1]}`;
    if (parts[0]) return `${parts[0]}–`;
  }
  return str;
}

function formatReviewDate(dateStr?: string): string {
  if (!dateStr) return '';
  const trimmed = dateStr.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [y, m, d] = trimmed.split('-');
    return `${d}.${m}.${y}`;
  }
  return trimmed;
}

export const ImagePreviewModal: React.FC<ImagePreviewModalProps> = ({
  item,
  categories = [],
  allItems = [],
  allCategories,
  viewSettings,
  customBadges,
  onEdit,
  onSelectItem,
  onClose,
  onBadgeClick,
}) => {
  const isGame = item.mainTab === 'game';
  const isBook = item.mainTab === 'book';
  const palette = isGame ? GAME_COLORS : isBook ? BOOK_COLORS : MEDIA_COLORS;
  const baseColor = palette[item.cat] || (isBook ? '#8a6fbf' : '#3b82f6');
  const catObj = categories.find((c) => c.id === item.cat);
  const isPlanned = isPlannedItem(item);
  const isOngoing = isOngoingItem(item);

  const [showTitleCopiedFeedback, setShowTitleCopiedFeedback] = useState(false);
  const copiedTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const handleTitleDoubleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!item.title) return;
    navigator.clipboard.writeText(item.title).then(() => {
      setShowTitleCopiedFeedback(true);
      if (copiedTimeoutRef.current) clearTimeout(copiedTimeoutRef.current);
      copiedTimeoutRef.current = setTimeout(() => {
        setShowTitleCopiedFeedback(false);
      }, 1400);
    }).catch(() => {});
  };

  // Custom Badges (prestij ve denge: maks 4 rozet)
  const assignedBadges: CustomBadge[] = useMemo(() => {
    if (!item.badges || item.badges.length === 0) return [];
    let badgesList = customBadges;
    if (!badgesList || badgesList.length === 0) {
      try {
        const stored = localStorage.getItem('lore_custom_badges');
        if (stored) badgesList = JSON.parse(stored);
      } catch {}
    }
    if (!badgesList || badgesList.length === 0) return [];
    const map = new Map(badgesList.map((b) => [b.id, b]));
    return item.badges
      .map((id) => map.get(id))
      .filter((b): b is CustomBadge => Boolean(b))
      .slice(0, 4);
  }, [item.badges, customBadges]);

  const [activeMobileBadgeId, setActiveMobileBadgeId] = useState<string | null>(null);
  const mobileBadgeTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    return () => {
      if (mobileBadgeTimerRef.current) {
        clearTimeout(mobileBadgeTimerRef.current);
      }
    };
  }, []);

  const handleBadgeClick = (e: React.MouseEvent, badge: CustomBadge) => {
    e.stopPropagation();
    if (onBadgeClick) {
      onBadgeClick(badge, item);
      return;
    }
    if (mobileBadgeTimerRef.current) {
      clearTimeout(mobileBadgeTimerRef.current);
    }
    if (activeMobileBadgeId === badge.id) {
      setActiveMobileBadgeId(null);
    } else {
      setActiveMobileBadgeId(badge.id);
      mobileBadgeTimerRef.current = setTimeout(() => {
        setActiveMobileBadgeId(null);
      }, 2500);
    }
  };

  const [isFlipped, setIsFlipped] = useState(false);
  const [selectedCharIndex, setSelectedCharIndex] = useState<number | null>(null);
  const selectedCharacter = selectedCharIndex !== null && item.characters && item.characters[selectedCharIndex] ? item.characters[selectedCharIndex] : null;

  // Touch & swipe handling for character lightbox
  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const wasSwipeRef = useRef<boolean>(false);

  const goToNextCharacter = useCallback(() => {
    const chars = item.characters || [];
    if (chars.length <= 1) return;
    setSelectedCharIndex((prev) => {
      if (prev === null) return 0;
      return (prev + 1) % chars.length;
    });
  }, [item.characters]);

  const goToPrevCharacter = useCallback(() => {
    const chars = item.characters || [];
    if (chars.length <= 1) return;
    setSelectedCharIndex((prev) => {
      if (prev === null) return chars.length - 1;
      return (prev - 1 + chars.length) % chars.length;
    });
  }, [item.characters]);

  const [showAnnouncementModal, setShowAnnouncementModal] = useState(false);
  const [isFollowHovered, setIsFollowHovered] = useState(false);
  const [showSeriesPopover, setShowSeriesPopover] = useState(false);
  const [desktopPopoverStyle, setDesktopPopoverStyle] = useState<React.CSSProperties>({});

  const desktopSeriesRef = useRef<HTMLDivElement>(null);
  const mobileSeriesRef = useRef<HTMLDivElement>(null);
  const desktopSeriesPopoverRef = useRef<HTMLDivElement>(null);
  const mobileSeriesPopoverRef = useRef<HTMLDivElement>(null);
  const desktopModalCardRef = useRef<HTMLDivElement>(null);

  // Orbit Deep Link Triple-Tap Refs (Media Only, Title Click on Mobile)
  const titleTapCountRef = useRef(0);
  const titleTapTimerRef = useRef<NodeJS.Timeout | null>(null);

  const followModel = getFollowModel(viewSettings?.followIndicatorModel);
  const followColor = getFollowColor(viewSettings?.followIndicatorColor);
  const hasFollowInfo = Boolean(item.expectedDate?.trim() || item.followNotes?.trim());

  // Dynamic collision detection & positioning for desktop series popover
  const computeDesktopPopoverPosition = useCallback((): React.CSSProperties | null => {
    const btn = desktopSeriesRef.current;
    const card = desktopModalCardRef.current;
    if (!btn || !card) return null;

    const btnRect = btn.getBoundingClientRect();
    const cardRect = card.getBoundingClientRect();

    // Desired popover width on desktop
    const popoverWidth = Math.min(420, Math.max(340, cardRect.width - 40));
    
    // Calculate default left position: aligned with button's left edge
    let leftPos = btnRect.left - cardRect.left;

    // If it overflows the right edge of the card, shift it left so it docks comfortably inside the card
    if (leftPos + popoverWidth > cardRect.width - 16) {
      leftPos = cardRect.width - popoverWidth - 16;
    }

    // Ensure it doesn't overflow the left edge of the card
    if (leftPos < 16) {
      leftPos = 16;
    }

    // Top position: comfortably below the trigger button
    const topPos = (btnRect.bottom - cardRect.top) + 8;

    return {
      position: 'absolute',
      top: `${topPos}px`,
      left: `${leftPos}px`,
      width: `${popoverWidth}px`,
      maxHeight: `calc(${cardRect.height}px - ${topPos + 20}px)`,
    };
  }, []);

  useEffect(() => {
    if (showSeriesPopover) {
      const update = () => {
        const style = computeDesktopPopoverPosition();
        if (style) {
          setDesktopPopoverStyle(style);
        }
      };
      update();
      window.addEventListener('resize', update);
      return () => window.removeEventListener('resize', update);
    }
  }, [showSeriesPopover, computeDesktopPopoverPosition]);

  // Close series popover on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      // If clicked inside any series popover element or series button, do not close
      if (
        target.closest?.('#series-connected-popover-desktop') ||
        target.closest?.('#series-connected-popover-mobile') ||
        target.closest?.('#series-connected-icon-desktop-btn') ||
        target.closest?.('#series-connected-icon-mobile-btn') ||
        desktopSeriesRef.current?.contains(target) ||
        mobileSeriesRef.current?.contains(target) ||
        desktopSeriesPopoverRef.current?.contains(target) ||
        mobileSeriesPopoverRef.current?.contains(target)
      ) {
        return;
      }

      setShowSeriesPopover(false);
    };

    if (showSeriesPopover) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('touchstart', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [showSeriesPopover]);

  // Reset states when item changes
  useEffect(() => {
    setIsFlipped(false);
    setSelectedCharIndex(null);
    setShowAnnouncementModal(false);
    setShowSeriesPopover(false);
    titleTapCountRef.current = 0;
    if (titleTapTimerRef.current) {
      clearTimeout(titleTapTimerRef.current);
    }
  }, [item.id]);

  useEffect(() => {
    return () => {
      if (titleTapTimerRef.current) {
        clearTimeout(titleTapTimerRef.current);
      }
    };
  }, []);

  // Connected series items in the library
  const seriesItems = useMemo(() => {
    const currentSeries = item.seriesName?.trim().toLowerCase();
    if (!currentSeries) return [];

    const matches = (allItems || []).filter(
      (it) => it.seriesName && it.seriesName.trim().toLowerCase() === currentSeries
    );

    return matches.sort((a, b) => {
      if (a.seriesOrder !== undefined && b.seriesOrder !== undefined) {
        return a.seriesOrder - b.seriesOrder;
      }
      if (a.seriesOrder !== undefined) return -1;
      if (b.seriesOrder !== undefined) return 1;

      const yearA = typeof a.releaseYear === 'number' ? a.releaseYear : parseInt(String(a.releaseYear || '0'), 10) || 0;
      const yearB = typeof b.releaseYear === 'number' ? b.releaseYear : parseInt(String(b.releaseYear || '0'), 10) || 0;
      if (yearA !== yearB) return yearA - yearB;
      return a.title.localeCompare(b.title, 'tr');
    });
  }, [item.seriesName, allItems]);

  const hasOtherSeriesItems = seriesItems.length > 1;

  // Close on 'Escape', Open edit on 'Space'
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (showAnnouncementModal) {
          setShowAnnouncementModal(false);
        } else if (selectedCharIndex !== null) {
          setSelectedCharIndex(null);
        } else if (showSeriesPopover) {
          setShowSeriesPopover(false);
        } else {
          onClose();
        }
        return;
      }

      // Sol / Sağ ok tuşları ile karakterler arası geçiş (ek klavye desteği)
      if (selectedCharIndex !== null && item.characters && item.characters.length > 1) {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          e.stopPropagation();
          goToNextCharacter();
          return;
        }
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          e.stopPropagation();
          goToPrevCharacter();
          return;
        }
      }

      // Space key -> Open Edit Modal for this item if not editing an input
      if (e.code === 'Space' || e.key === ' ') {
        const activeElem = document.activeElement;
        const isTyping =
          activeElem &&
          (activeElem.tagName === 'INPUT' ||
            activeElem.tagName === 'TEXTAREA' ||
            (activeElem as HTMLElement).isContentEditable);
        if (!isTyping && onEdit) {
          e.preventDefault();
          e.stopPropagation();
          onEdit(item);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [onClose, onEdit, item, selectedCharIndex, showAnnouncementModal, showSeriesPopover, goToNextCharacter, goToPrevCharacter]);

  // Format watch/completion date as DD.MM.YYYY (Hidden for -ecek and -yor)
  const displayDate = (() => {
    if (isPlanned || isOngoing) {
      return null;
    }
    if (!item.date || item.date === '??' || item.date === '??.??' || item.date === 'unknown' || item.date.startsWith('0000')) {
      return '??';
    }
    // Convert YYYY-MM-DD to DD.MM.YYYY
    if (item.date.includes('-')) {
      const parts = item.date.split('-');
      if (parts.length === 3) {
        const year = parts[0];
        const month = parts[1].padStart(2, '0');
        const day = parts[2].padStart(2, '0');
        return `${day}.${month}.${year}`;
      } else if (parts.length === 2) {
        return `${parts[1].padStart(2, '0')}.${parts[0]}`;
      }
    }
    // If already dot-separated
    if (item.date.includes('.')) {
      const parts = item.date.split('.');
      if (parts.length === 3) {
        const day = parts[0].padStart(2, '0');
        const month = parts[1].padStart(2, '0');
        const year = parts[2];
        return `${day}.${month}.${year}`;
      }
    }
    return item.date;
  })();

  const hasCharacters = Boolean(item.characters && item.characters.length > 0);

  // Oyun Durum İkonu (Yazısız Sadece Rozet - Tamamlandı için gereksiz ikon kaldırıldı)
  const renderGameStatusIcon = (status: GameStatus) => {
    switch (status) {
      case 'Tamamlandı':
        return null;
      case '%100 Başarım':
        return <Trophy className="w-3.5 h-3.5 text-amber-400" />;
      case 'Yarım Bırakıldı':
        return <PauseCircle className="w-3.5 h-3.5 text-rose-400" />;
      case 'Oynanıyor':
        return <Gamepad2 className="w-3.5 h-3.5 text-cyan-400" />;
      case 'Oynanacak':
        return <Bookmark className="w-3.5 h-3.5 text-purple-400 fill-purple-400" />;
      default:
        return null;
    }
  };

  // Orbit Deep Link Triple-Tap Handler (Only for Media items in 'İzlenecek' or 'İzleniyor' status)
  const isOrbitEligible = item.mainTab === 'media' && (() => {
    const status = getMediaStatus(item);
    return status === 'İzlenecek' || status === 'İzleniyor';
  })();

  const handleTitleTripleClick = async (e: React.MouseEvent | React.TouchEvent) => {
    // 1. Sadece 'İzlenecek' ve 'İzleniyor' durumundaki Medya kartlarında engelleme ve sayaç çalışır.
    // 'Tamamlandı' ve 'Yarım Bırakıldı' kartlarında hiçbir şey engellenmez; kart doğal olarak arkaya döner (flip olur).
    if (!isOrbitEligible) return;

    // 2. Yalnızca uygun kartlarda tıklamanın karta ulaşıp çevirmesini (flip) durdur
    e.stopPropagation();

    // 3. Tıklama sayacını artır
    titleTapCountRef.current += 1;

    if (titleTapTimerRef.current) {
      clearTimeout(titleTapTimerRef.current);
    }

    if (titleTapCountRef.current >= 3) {
      titleTapCountRef.current = 0;

      // Afiş görseli varsa cihazın panosuna (Clipboard) sessizce kopyala
      if (item.thumbnail) {
        try {
          await copyImageToClipboard(item.thumbnail);
        } catch {
          // Panoya kopyalama tarayıcı kısıtlamasına takılsa bile Orbit yine de açılacaktır
        }
      }

      // Orbit Media Type belirle (Anime, Dizi, Belgesel veya fallback: Film)
      const catName = (catObj?.name || '').toLowerCase();
      const subName = (item.sub || '').toLowerCase();
      const combined = `${catName} ${subName}`;

      let mediaType = 'Film';
      if (combined.includes('anime')) {
        mediaType = 'Anime';
      } else if (combined.includes('dizi') || combined.includes('series')) {
        mediaType = 'Dizi';
      } else if (combined.includes('belgesel') || combined.includes('doc')) {
        mediaType = 'Belgesel';
      } else {
        mediaType = 'Film';
      }

      const overviewText = (item.desc || '').trim();

      const params = new URLSearchParams();
      params.set('title', (item.title || '').trim());
      params.set('category', 'MAIN');
      params.set('media_type', mediaType);
      if (overviewText) {
        params.set('overview', overviewText);
      }

      const orbitDeepLink = `orbit://library/add?${params.toString()}`;

      // Sessizce Orbit uygulamasını tetikle (Sıfır toast, sıfır bildirim)
      window.location.href = orbitDeepLink;
    } else {
      // 800ms içinde 3. tıklama gelmezse sayacı sıfırla
      titleTapTimerRef.current = setTimeout(() => {
        titleTapCountRef.current = 0;
      }, 800);
    }
  };

  // Series Connected Popover
  const renderSeriesPopover = (isMobile: boolean) => (
    <div
      ref={isMobile ? mobileSeriesPopoverRef : desktopSeriesPopoverRef}
      id={`series-connected-popover-${isMobile ? 'mobile' : 'desktop'}`}
      style={!isMobile ? desktopPopoverStyle : undefined}
      className={`z-50 bg-[#121624]/98 border border-indigo-500/50 shadow-2xl backdrop-blur-2xl animate-in duration-200 ${
        isMobile
          ? 'absolute top-0 inset-x-0 max-h-[540px] rounded-2xl p-2.5 sm:p-3 flex flex-col fade-in zoom-in-95'
          : 'absolute rounded-2xl p-3.5 sm:p-4 flex flex-col fade-in zoom-in-95'
      }`}
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      {/* Popover Header */}
      <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="p-1.5 sm:p-2 rounded-xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 shrink-0">
            <Layers className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h4 className="text-xs sm:text-sm font-bold text-white truncate">
              {item.seriesName}
            </h4>
            <p className="text-[10px] sm:text-[11px] text-slate-400 font-medium">
              {seriesItems.length} Yapım
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowSeriesPopover(false)}
          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          title="Kapat"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Items List */}
      <div className={`overflow-y-auto custom-scrollbar pr-0.5 ${
        isMobile ? 'space-y-1.5 max-h-[460px]' : 'space-y-2 max-h-[400px] pr-1'
      }`}>
        {seriesItems.map((sItem) => {
          const isCurrent = sItem.id === item.id;
          const catList = allCategories && allCategories.length > 0 ? allCategories : categories;
          const sCatObj = catList.find((c) => c.id === sItem.cat);
          const sCatName = sCatObj?.name || (sItem.mainTab === 'game' ? 'Oyun' : 'Medya');

          return (
            <div
              key={sItem.id}
              onClick={(e) => {
                e.stopPropagation();
                if (!isCurrent) {
                  onSelectItem?.(sItem);
                  setShowSeriesPopover(false);
                }
              }}
              className={`flex items-center rounded-xl border transition-all ${
                isMobile ? 'gap-2 p-2' : 'gap-3 p-2.5 sm:p-3'
              } ${
                isCurrent
                  ? 'bg-indigo-600/25 border-indigo-400/70 ring-1 ring-indigo-400/50 shadow-md shadow-indigo-950/40 select-none'
                  : 'bg-white/[0.03] hover:bg-white/[0.09] border-white/10 hover:border-indigo-400/50 cursor-pointer group/sitem'
              }`}
            >
              {/* Order Number (Pure Number, no # sign) */}
              <div className={`flex flex-col items-center justify-center shrink-0 ${isMobile ? 'w-4' : 'w-5'}`}>
                <span
                  className={`font-bold rounded-md text-center ${
                    isMobile ? 'text-[10px] px-1 py-0.5 min-w-[18px]' : 'text-[11px] px-1.5 py-0.5 min-w-[20px]'
                  } ${
                    isCurrent
                      ? 'bg-indigo-500 text-white shadow'
                      : 'bg-white/10 text-slate-300 group-hover/sitem:bg-indigo-500/80 group-hover/sitem:text-white'
                  }`}
                >
                  {sItem.seriesOrder !== undefined ? sItem.seriesOrder : '—'}
                </span>
              </div>

              {/* Thumbnail Poster */}
              <div className={`rounded-lg overflow-hidden border border-white/15 bg-black/40 shrink-0 flex items-center justify-center shadow ${
                isMobile ? 'w-10 h-14' : 'w-12 h-16'
              }`}>
                {sItem.thumbnail ? (
                  <img
                    src={sItem.thumbnail}
                    alt={sItem.title}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-[9px] font-bold text-slate-500 text-center px-1">
                    {sItem.title.slice(0, 4)}
                  </span>
                )}
              </div>

              {/* Title & Category / Year */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 mb-0.5">
                  <span className={`font-bold text-slate-100 truncate group-hover/sitem:text-indigo-200 transition-colors ${
                    isMobile ? 'text-[12px] leading-tight' : 'text-[13px] sm:text-[15px]'
                  }`}>
                    {sItem.title}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-slate-400 flex-wrap">
                  <span className={`rounded-md bg-white/5 border border-white/10 text-slate-200 font-semibold ${
                    isMobile ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px] sm:text-xs'
                  }`}>
                    {sItem.mainTab === 'game' ? '🎮 ' : sItem.mainTab === 'book' ? '📚 ' : '🎬 '}
                    {sCatName}
                    {sItem.sub ? ` - ${sItem.sub}` : ''}
                  </span>
                  {sItem.releaseYear && (
                    <span className={`text-slate-400 ${isMobile ? 'text-[10px]' : 'text-[11px]'}`}>
                      {formatReleaseYear(sItem.releaseYear)}
                    </span>
                  )}
                </div>
              </div>

              {/* Star Rating Docked to Far Right */}
              <div className="shrink-0 pl-1 flex items-center justify-end">
                {sItem.rating > 0 ? (
                  <div className={`flex items-center rounded-lg bg-amber-500/10 border border-amber-500/25 text-amber-300 font-bold shadow-xs ${
                    isMobile ? 'gap-0.5 px-1.5 py-0.5 text-[10px]' : 'gap-1 px-2 py-0.5 text-xs'
                  }`}>
                    <RatingBadgeIcon
                      type={viewSettings?.ratingIcon || 'star-2'}
                      className={`fill-amber-400 text-amber-400 shrink-0 ${isMobile ? 'w-3 h-3' : 'w-3.5 h-3.5'}`}
                    />
                    <span>{sItem.rating}</span>
                  </div>
                ) : (
                  <span className="text-slate-600 text-[10px] px-1">—</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div
      id="item-detail-preview-overlay"
      onClick={onClose}
      className="fixed inset-0 z-60 flex items-center justify-center p-3 sm:p-6 md:p-8 bg-black/85 backdrop-blur-md transition-opacity animate-in fade-in duration-200 select-none overflow-y-auto"
    >
      {/* ===================== DESKTOP VIEW (MD and Above: 2-Sütunlu Geniş Panel) ===================== */}
      <div
        ref={desktopModalCardRef}
        id="item-detail-desktop-card"
        onClick={(e) => e.stopPropagation()}
        className="hidden md:flex relative w-full max-w-6xl h-[88vh] max-h-[820px] rounded-2xl overflow-hidden bg-[#10141f] border border-white/15 shadow-2xl shadow-black/90 animate-in zoom-in-95 duration-200"
      >
        {/* Action Buttons Top Right: Edit & Close */}
        <div className="absolute top-4 right-4 z-30 flex items-center gap-1.5 bg-black/50 backdrop-blur-md border border-white/10 rounded-full p-1 shadow-xl">
          {onEdit && (
            <button
              id="edit-preview-desktop-btn"
              type="button"
              onClick={() => onEdit(item)}
              title="Kartı Düzenle"
              className="p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer flex items-center justify-center"
            >
              <Pencil className="w-4 h-4" />
            </button>
          )}
          <button
            id="close-preview-desktop-btn"
            onClick={onClose}
            title="Kapat (ESC)"
            className="p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sol Sütun: Büyütülmüş Afiş, Rozetler & Afiş Altında Tür ve Yapım Yılı */}
        <div className="w-[380px] lg:w-[430px] xl:w-[450px] shrink-0 h-full bg-black/60 border-r border-white/10 p-5 lg:p-6 flex flex-col justify-start relative overflow-y-auto custom-scrollbar">
          {/* 1. Afişin Konumu ve Boşlukların Giderilmesi: Afiş en tepeye yaslanır, aspect-[2/3], rozetler doğrudan afiş sınırlarına oturur */}
          <div className="w-full aspect-[2/3] max-h-[560px] rounded-xl overflow-hidden border border-white/15 bg-[#12141c] shadow-2xl relative shrink-0">
            {item.thumbnail ? (
              <img
                src={item.thumbnail}
                alt={item.title}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center space-y-2">
                <span
                  className="text-xl font-bold leading-snug drop-shadow"
                  style={{ color: baseColor }}
                >
                  {item.title}
                </span>
                <span className="text-xs text-slate-400">Görsel bulunmuyor</span>
              </div>
            )}

            {/* Rozet Arka Planı: Yumuşak Tül Gölge Yastığı (Yalnızca rozet varsa ve rozet adedine göre dinamik uzar) */}
            {assignedBadges.length > 0 && (
              <div
                className={`absolute top-0 right-0 pointer-events-none z-[15] transition-all duration-300 ${
                  assignedBadges.length === 1
                    ? (!isPlanned && item.rating > 0 ? 'h-[100px]' : 'h-[72px]')
                    : assignedBadges.length === 2
                    ? (!isPlanned && item.rating > 0 ? 'h-[162px]' : 'h-[134px]')
                    : assignedBadges.length === 3
                    ? (!isPlanned && item.rating > 0 ? 'h-[224px]' : 'h-[196px]')
                    : (!isPlanned && item.rating > 0 ? 'h-[286px]' : 'h-[258px]')
                } w-[68px] sm:w-[76px]`}
                style={{
                  background:
                    'radial-gradient(ellipse at 100% 0%, rgba(0,0,0,0.40) 0%, rgba(0,0,0,0.20) 35%, rgba(0,0,0,0.04) 60%, rgba(0,0,0,0) 80%, transparent 100%)',
                }}
              />
            )}

            {/* ROZET 1 - SOL ÜST: İzlenme / Tamamlama Tarihi (Takvim ikonu kaldırıldı, GG.AA.YYYY formatı - Hidden for -ecek and -yor) */}
            {Boolean(displayDate) && (
              <div className="absolute top-2.5 left-2.5 z-20 pointer-events-none">
                <div
                  title={isBook ? `Okunma Tarihi: ${displayDate}` : undefined}
                  className="px-2.5 py-1 rounded-lg bg-black/85 backdrop-blur-md border border-white/15 text-xs font-semibold text-slate-200 flex items-center shadow-lg"
                >
                  <span>{displayDate}</span>
                </div>
              </div>
            )}

            {/* ROZET 2 - SAĞ ÜST: Puan ve Altında Dikey Asılı Özel Rozetler */}
            <div className="absolute top-2.5 right-2.5 z-20 flex flex-col items-center gap-[7px] pointer-events-none">
              {!isPlanned && item.rating > 0 && (
                <div className="px-2.5 py-1 rounded-lg bg-black/85 backdrop-blur-md border border-amber-500/40 text-xs font-black text-amber-300 flex items-center gap-1 shadow-lg pointer-events-auto">
                  <RatingBadgeIcon
                    type={viewSettings?.ratingIcon}
                    className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0"
                  />
                  <span>{item.rating}</span>
                </div>
              )}

              {/* Custom Badges (Maksimum 4 rozet, Puan ile dikey eksende ortalı) */}
              {assignedBadges.length > 0 && (
                <div className="flex flex-col items-center gap-[14px] pointer-events-auto">
                  {assignedBadges.map((badge) => {
                    const colorOpt = getBadgeColorOption(badge.color);
                    const isGlowActive = viewSettings?.badgeGlowEnabled !== false;
                    const isMobileActive = activeMobileBadgeId === badge.id;

                    return (
                      <div
                        key={badge.id}
                        id={`preview-badge-${item.id}-${badge.id}`}
                        onClick={(e) => handleBadgeClick(e, badge)}
                        className="group/badge relative pointer-events-auto cursor-pointer"
                      >
                        {/* Rozet Saf Şeffaf Madalya (Detay penceresi vitrin boyutu: PC 54px, Mobil 52px) */}
                        <div
                          className={`w-[52px] h-[52px] sm:w-[54px] sm:h-[54px] flex items-center justify-center transition-all duration-200 ease-out select-none hover:scale-115 active:scale-95 ${
                            isMobileActive ? 'scale-115' : ''
                          }`}
                        >
                          <img
                            src={badge.iconData}
                            alt={badge.name}
                            className="w-full h-full object-contain select-none transition-all duration-200"
                            style={{
                              transform: badge.scale && badge.scale !== 1 ? `scale(${badge.scale})` : undefined,
                              filter: isGlowActive
                                ? (isMobileActive
                                    ? `drop-shadow(0 0 2px rgba(0,0,0,0.98)) drop-shadow(0 0 4px rgba(0,0,0,0.85)) drop-shadow(0 0 12px ${colorOpt.hex}) drop-shadow(0 0 24px ${colorOpt.hex}95) drop-shadow(0 3px 6px rgba(0,0,0,0.95))`
                                    : `drop-shadow(0 0 2px rgba(0,0,0,0.98)) drop-shadow(0 0 4px rgba(0,0,0,0.85)) drop-shadow(0 0 8px ${colorOpt.hex}) drop-shadow(0 2px 5px rgba(0,0,0,0.85))`)
                                : 'drop-shadow(0 0 2px rgba(0,0,0,0.98)) drop-shadow(0 0 4px rgba(0,0,0,0.85)) drop-shadow(0 2px 6px rgba(0,0,0,0.95))',
                            }}
                            loading="lazy"
                          />
                        </div>

                        {/* Sola Doğru Açılan Unvan Balonu (Tooltip) */}
                        <div
                          className={`absolute right-full top-1/2 -translate-y-1/2 mr-2.5 pointer-events-none transition-all duration-200 z-50 whitespace-nowrap ${
                            isMobileActive
                              ? 'opacity-100 scale-100 translate-x-0'
                              : 'opacity-0 scale-95 translate-x-1 group-hover/badge:opacity-100 group-hover/badge:scale-100 group-hover/badge:translate-x-0'
                          }`}
                        >
                          <div
                            className="relative px-3 py-1.5 rounded-xl bg-[#0d111a]/95 border text-left shadow-2xl backdrop-blur-xl flex items-center gap-1.5"
                            style={{
                              borderColor: isGlowActive ? `${colorOpt.hex}88` : 'rgba(255, 255, 255, 0.25)',
                              boxShadow: isGlowActive
                                ? `0 10px 25px -3px rgba(0, 0, 0, 0.85), 0 0 14px ${colorOpt.hex}45`
                                : '0 10px 25px -3px rgba(0, 0, 0, 0.85)',
                            }}
                          >
                            {/* Küçük ok işareti (sağa dönük, rozeti işaret eden) */}
                            <div
                              className="absolute -right-1 top-1/2 -translate-y-1/2 w-2 h-2 rotate-45 bg-[#0d111a]/95 border-t border-r"
                              style={{
                                borderColor: isGlowActive ? `${colorOpt.hex}88` : 'rgba(255, 255, 255, 0.25)',
                              }}
                            />

                            {/* Rozet Unvan Metni */}
                            <span
                              className="text-xs font-bold tracking-tight max-w-[240px] truncate"
                              style={{
                                color: isGlowActive ? colorOpt.hex : '#f1f5f9',
                                textShadow: isGlowActive ? `0 0 8px ${colorOpt.hex}60` : undefined,
                              }}
                            >
                              {badge.name}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Medya İçin: SOL ALT: Sadece Durum Rozeti (Yazısız Sadece Rozet) */}
            {!isGame && !isBook && (item.watching || item.following || item.dropped) && (
              <div className="absolute bottom-2.5 left-2.5 z-20 flex items-center gap-1.5">
                {item.watching && (
                  <div
                    title="İzleniyor"
                    className="p-1.5 rounded-lg bg-cyan-950/85 backdrop-blur-md border border-cyan-400/40 text-cyan-300 shadow-lg flex items-center justify-center"
                  >
                    <Tv className="w-3.5 h-3.5 text-cyan-400" />
                  </div>
                )}
                {item.following && (
                  <div
                    className="relative"
                    onMouseEnter={() => setIsFollowHovered(true)}
                    onMouseLeave={() => setIsFollowHovered(false)}
                  >
                    <FollowBadge
                      id={`preview-badge-following-${item.id}`}
                      hasFollowInfo={hasFollowInfo}
                      model={followModel.id}
                      color={followColor.id}
                      badgeStyle="default"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (hasFollowInfo) {
                          setShowAnnouncementModal(true);
                        }
                      }}
                    />

                    {/* Hover Tooltip Popup if has follow info */}
                    {hasFollowInfo && isFollowHovered && !showAnnouncementModal && (
                      <div
                        onClick={(e) => {
                          e.stopPropagation();
                          setShowAnnouncementModal(true);
                        }}
                        className="absolute bottom-full left-0 mb-2 w-64 p-3 rounded-xl bg-[#0f131d] border border-sky-400/40 shadow-2xl text-left z-30 cursor-pointer animate-in fade-in zoom-in-95 duration-150 pointer-events-auto"
                        style={{
                          boxShadow: '0 10px 30px rgba(0,0,0,0.8), 0 0 15px rgba(56,189,248,0.2)',
                        }}
                      >
                        <div className="flex items-center gap-1.5 text-sky-400 text-[10px] font-bold uppercase tracking-wider mb-1">
                          <BookmarkCheck className="w-3.5 h-3.5" />
                          <span>Takip Gelişmesi</span>
                        </div>
                        {item.expectedDate?.trim() && (
                          <div className="text-xs font-semibold text-slate-100 truncate">
                            {item.expectedDate}
                          </div>
                        )}
                        {item.followNotes?.trim() && (
                          <div className="text-[11px] text-slate-300 line-clamp-2 leading-relaxed mt-1">
                            {item.followNotes}
                          </div>
                        )}
                        <span className="block text-[9px] text-sky-400/90 font-medium mt-1.5">
                          Tümünü görmek için tıkla
                        </span>
                      </div>
                    )}
                  </div>
                )}
                {item.dropped && (
                  <div
                    title="Yarım Bırakıldı"
                    className="p-1.5 rounded-lg bg-rose-950/85 backdrop-blur-md border border-rose-400/40 text-rose-300 shadow-lg flex items-center justify-center"
                  >
                    <PauseCircle className="w-3.5 h-3.5 text-rose-400" />
                  </div>
                )}
              </div>
            )}

            {/* Kitap İçin: SOL ALT: Okunuyor / Yarım Bırakıldı */}
            {isBook && (item.reading || item.dropped) && (
              <div className="absolute bottom-2.5 left-2.5 z-20 flex items-center gap-1.5 pointer-events-none">
                {item.reading && (
                  <div
                    title="Şu an okunuyor..."
                    className="p-1.5 rounded-lg bg-blue-950/85 backdrop-blur-md border border-blue-400/40 text-blue-300 shadow-lg flex items-center justify-center"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-blue-400" />
                  </div>
                )}
                {item.dropped && (
                  <div
                    title="Yarım Bırakıldı"
                    className="p-1.5 rounded-lg bg-rose-950/85 backdrop-blur-md border border-rose-400/40 text-rose-300 shadow-lg flex items-center justify-center"
                  >
                    <PauseCircle className="w-3.5 h-3.5 text-rose-400" />
                  </div>
                )}
              </div>
            )}

            {/* Kitap İçin: SOL ALT: Okunacak + Kütüphanede (sadece ikon) */}
            {isBook && item.inLibrary && (item.bookStatus === 'Okunacak' || item.toRead) && (
              <div className="absolute bottom-2.5 left-2.5 z-20 flex items-center gap-1.5 pointer-events-none">
                <div
                  title="Kütüphanede"
                  className="p-1.5 rounded-lg bg-amber-950/85 backdrop-blur-md border border-amber-400/40 text-amber-300 shadow-lg flex items-center justify-center"
                >
                  <Library className="w-3.5 h-3.5 text-amber-400" />
                </div>
              </div>
            )}

            {/* Oyun İçin: SOL ALT: Oynama Süresi + Yanında Varsa Durum Rozeti (Yazısız Sadece Rozet) */}
            {isGame && Boolean((item.hours !== undefined && item.hours > 0) || (item.status && renderGameStatusIcon(item.status))) && (
              <div className="absolute bottom-2.5 left-2.5 z-20 flex items-center gap-1.5 pointer-events-none">
                {item.hours !== undefined && item.hours > 0 && (
                  <div className="px-2 py-1 rounded-lg bg-black/85 backdrop-blur-md border border-white/15 text-[11px] font-semibold text-slate-200 flex items-center gap-1 shadow-lg">
                    <Clock className="w-3 h-3 text-slate-400" />
                    <span>{item.hours}s</span>
                  </div>
                )}
                {item.status && renderGameStatusIcon(item.status) && (
                  <div
                    title={item.status}
                    className={`p-1.5 rounded-lg backdrop-blur-md shadow-lg flex items-center justify-center ${
                      item.status === 'Yarım Bırakıldı'
                        ? 'bg-rose-950/85 border border-rose-400/40 text-rose-300'
                        : 'bg-black/85 border border-white/15'
                    }`}
                  >
                    {renderGameStatusIcon(item.status)}
                  </div>
                )}
              </div>
            )}

            {/* PC: SAĞ ALT: Anki İkonu (Solda), Kitap Sayfa Sayısı veya Oyun Başarım Yüzdesi (Sağda) */}
            <div className="absolute bottom-2.5 right-2.5 z-20 flex items-center gap-1.5 pointer-events-none">
              {Boolean(item.anki) && (
                <div
                  title="Anki Destesine Eklendi"
                  className="h-6 w-6 rounded-lg bg-emerald-950/85 backdrop-blur-md border border-emerald-400/40 text-emerald-300 shadow-lg flex items-center justify-center"
                >
                  <Layers className="w-3.5 h-3.5 text-emerald-400" />
                </div>
              )}
              {isGame && item.achPercent !== null && item.achPercent !== undefined && item.achPercent > 0 && (
                <div className="h-6 px-2 rounded-lg bg-emerald-950/85 backdrop-blur-md border border-emerald-400/40 text-[11px] font-bold text-emerald-300 flex items-center justify-center shadow-lg">
                  <span>%{item.achPercent}</span>
                </div>
              )}
              {isBook && item.pageCount !== undefined && item.pageCount > 0 && (
                <div
                  title={`Sayfa Sayısı: ${item.pageCount}`}
                  className="h-6 px-2 rounded-lg bg-black/85 backdrop-blur-md border border-white/20 text-[11px] font-semibold text-slate-200 flex items-center justify-center shadow-lg"
                >
                  <span>{item.pageCount}s</span>
                </div>
              )}
            </div>
          </div>

          {/* 2. Afişin Altındaki Alana Bilgilerin Taşınması */}
          {/* Ana Kategori (Dizi, Film, Anime, Oyun, Kitap vb.), Format (Kitap için) ve Yapım/Basım Yılı */}
          <div className="w-full mt-3 pt-1 flex items-center justify-between gap-2 px-0.5 shrink-0">
            {/* İçerik Türü & Breadcrumb (Başındaki nokta kaldırıldı) */}
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200 min-w-0">
              <span className="tracking-wide">
                {catObj?.name || (isBook ? 'Kitap' : isGame ? 'Oyun' : 'Medya')}
              </span>
              {item.sub && (
                <>
                  <span className="text-slate-500 font-normal select-none">›</span>
                  <span className="text-slate-300 font-medium truncate">{item.sub}</span>
                </>
              )}
            </div>

            {/* Sağ Taraf: Format Rozeti (Yapım/Basım Yılının Solunda) + Yapım / Basım Yılı */}
            <div className="flex items-center gap-1.5 shrink-0">
              {/* Kitap İçin: Format Rozeti (Yapım/Basım yılının solunda) */}
              {isBook && item.format && (
                <span className="px-2 py-0.5 rounded-md bg-indigo-500/10 border border-indigo-500/25 text-indigo-300 text-[11px] font-medium flex items-center gap-1">
                  <BookOpen className="w-3 h-3 text-indigo-400" />
                  <span>{item.format}</span>
                </span>
              )}

              {/* Yapım / Basım Yılı (İkon kaldırıldı) */}
              {item.releaseYear ? (
                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.05] border border-white/10 text-xs font-medium text-slate-200">
                  <span className="text-slate-400 text-[11px]">{isBook ? 'Basım:' : 'Yapım:'}</span>
                  <span className="font-bold text-slate-100">{formatReleaseYear(item.releaseYear)}</span>
                </div>
              ) : null}
            </div>
          </div>

          {/* Anime / Kategori ve Yapım Yılı ile Türler arasına ayırıcı çizgi */}
          <div className="w-full border-t border-white/10 my-3 shrink-0" />

          {/* Tür Etiketleri (Aksiyon, Macera vb.): Sağ taraftaki kalabalıktan alınıp sol sütunda, afişin hemen altındaki bu ferah alana taşındı */}
          {item.genre && item.genre.length > 0 && (
            <div className="w-full space-y-1.5 px-0.5 shrink-0">
              <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold flex items-center gap-1">
                <Tags className="w-3 h-3 text-emerald-400" /> Türler
              </span>
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto custom-scrollbar">
                {item.genre.map((g) => (
                  <span
                    key={g}
                    className="px-2 py-0.5 rounded-md bg-white/[0.06] border border-white/10 text-slate-300 text-xs font-medium"
                  >
                    {g}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Oyuncular / Seslendirme (Yalnızca Medya ve veri varsa - Türler'in Hemen Altında) */}
          {!isGame && !isBook && item.actors && item.actors.length > 0 && (
            <div className={`w-full space-y-1.5 px-0.5 shrink-0 ${item.genre && item.genre.length > 0 ? 'mt-3' : ''}`}>
              <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold flex items-center gap-1">
                <Users className="w-3 h-3 text-sky-400" /> Oyuncular / Seslendirme
              </span>
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto custom-scrollbar">
                {item.actors.map((actor) => (
                  <span
                    key={actor}
                    className="px-2 py-0.5 rounded-md bg-white/[0.06] border border-white/10 text-slate-300 text-xs font-medium"
                  >
                    {actor}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* 3. Sağ Tarafın Sadeleştirilmesi ve Temizlenmesi */}
        {/* Alt Kategori kutusu tamamen kaldırıldı. Sağ taraf yalnızca: Başlık, Stüdyo/Yönetmen, KONUSU ve Karakterler */}
        <div className="flex-1 h-full p-6 lg:p-7 flex flex-col overflow-y-auto custom-scrollbar space-y-4">
          {/* Başlık (En tepede dev ve net) */}
          <div className="pr-12 flex items-center gap-3 flex-wrap">
            <h2
              onDoubleClick={handleTitleDoubleClick}
              title="Başlığı kopyalamak için çift tıklayın"
              className="text-2xl lg:text-3xl font-extrabold text-white tracking-tight leading-tight select-none cursor-pointer hover:text-blue-100 transition-colors"
            >
              {item.title}
            </h2>

            {/* Çift Tıklama Kopyalandı Bildirimi */}
            {showTitleCopiedFeedback && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 animate-in fade-in zoom-in-95 duration-150 shadow-sm">
                <Check className="w-3 h-3 text-emerald-400 stroke-[2.5]" />
                <span>Kopyalandı!</span>
              </span>
            )}

            {/* Bağlantılı Yapımlar İkonu (PC - Başlığın Sağında) */}
            {hasOtherSeriesItems && (
              <div className="relative inline-flex items-center" ref={desktopSeriesRef}>
                <button
                  type="button"
                  id="series-connected-icon-desktop-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!showSeriesPopover) {
                      const style = computeDesktopPopoverPosition();
                      if (style) {
                        setDesktopPopoverStyle(style);
                      }
                      setShowSeriesPopover(true);
                    } else {
                      setShowSeriesPopover(false);
                    }
                  }}
                  className={`relative p-2 rounded-xl border transition-all cursor-pointer group flex items-center justify-center shrink-0 shadow-lg ${
                    showSeriesPopover
                      ? 'bg-indigo-600 text-white border-indigo-400 shadow-indigo-500/30'
                      : 'bg-indigo-500/20 hover:bg-indigo-500/35 border-indigo-500/50 hover:border-indigo-400 text-indigo-300 hover:text-white animate-series-icon-pop'
                  }`}
                  title={`${item.seriesName} Serisi (${seriesItems.length} Yapım) - İlişkili yapımları görüntüle`}
                  aria-label="Bağlantılı Yapımlar"
                >
                  <Layers className="w-5 h-5 text-indigo-400 group-hover:text-indigo-200" />
                  <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-4 px-1 items-center justify-center rounded-full bg-indigo-600 text-[9px] font-bold text-white shadow ring-1 ring-black/50">
                    {seriesItems.length}
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* Stüdyo / Firma / Geliştirici / Yazar & Yönetmen & Çevirmen Rozetleri */}
          {((!isGame && !isBook && ((item.firm && item.firm.length > 0) || (item.director && item.director.length > 0))) ||
            (isGame && item.developer && item.developer.length > 0) ||
            (isBook && ((item.author && item.author.length > 0) || (item.publisher && item.publisher.length > 0) || (item.translator && item.translator.length > 0)))) && (
            <div className="flex flex-col gap-1.5 pt-0.5">
              {/* Kitap İçin: Yazar */}
              {isBook && item.author && item.author.length > 0 && (
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-slate-400 font-semibold shrink-0">Yazar:</span>
                  <div className="px-2.5 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/20 text-amber-300 flex items-center gap-1.5 font-medium">
                    <PenTool className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>{item.author.join(', ')}</span>
                  </div>
                </div>
              )}

              {/* Kitap İçin: Çevirmen & Yayınevi (Tek Satırda) */}
              {isBook && ((item.translator && item.translator.length > 0) || (item.publisher && item.publisher.length > 0)) && (
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-slate-400 font-semibold shrink-0">
                    {item.translator && item.translator.length > 0 && item.publisher && item.publisher.length > 0
                      ? 'Çevirmen, Yayınevi:'
                      : item.translator && item.translator.length > 0
                      ? 'Çevirmen:'
                      : 'Yayınevi:'}
                  </span>
                  <div className="px-2.5 py-0.5 rounded-md bg-purple-500/10 border border-purple-500/20 text-purple-200 flex items-center gap-1.5 font-medium">
                    {item.translator && item.translator.length > 0 && (
                      <span className="flex items-center gap-1 text-sky-300">
                        <Globe className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                        <span>{item.translator.join(', ')}</span>
                      </span>
                    )}
                    {item.translator && item.translator.length > 0 && item.publisher && item.publisher.length > 0 && (
                      <span className="text-slate-500 font-normal">,</span>
                    )}
                    {item.publisher && item.publisher.length > 0 && (
                      <span className="flex items-center gap-1 text-purple-300">
                        <Building2 className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                        <span>{item.publisher.join(', ')}</span>
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* 1. Satır: Firma (Medya) */}
              {!isGame && !isBook && item.firm && item.firm.length > 0 && (
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-slate-400 font-semibold shrink-0">Firma:</span>
                  <div className="px-2.5 py-0.5 rounded-md bg-purple-500/10 border border-purple-500/20 text-purple-300 flex items-center gap-1.5 font-medium">
                    <Building2 className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                    <span>{item.firm.join(', ')}</span>
                  </div>
                </div>
              )}

              {/* 2. Satır: Yönetmen (Medya) */}
              {!isGame && !isBook && item.director && item.director.length > 0 && (
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-slate-400 font-semibold shrink-0">Yönetmen:</span>
                  <div className="px-2.5 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/20 text-amber-300 flex items-center gap-1.5 font-medium">
                    <Clapperboard className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>{item.director.join(', ')}</span>
                  </div>
                </div>
              )}

              {/* Tek Satır: Geliştirici (Oyun) */}
              {isGame && item.developer && item.developer.length > 0 && (
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-slate-400 font-semibold shrink-0">Geliştirici:</span>
                  <div className="px-2.5 py-0.5 rounded-md bg-purple-500/10 border border-purple-500/20 text-purple-300 flex items-center gap-1.5 font-medium">
                    <Building2 className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                    <span>{item.developer.join(', ')}</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Yönetmen ve Konusu Arasına İnce ve Temiz Ayırıcı Çizgi */}
          <div className="w-full border-t border-white/10 my-0.5 shrink-0" />

          {/* KONUSU */}
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between">
              <span className="block text-[11px] uppercase font-bold tracking-wider text-slate-400">
                KONUSU
              </span>
            </div>
            {item.desc?.trim() ? (
              <div
                id="preview-desc-box"
                className="text-xs sm:text-sm text-slate-200 leading-relaxed whitespace-pre-wrap bg-white/[0.03] p-3.5 rounded-xl border border-white/10 min-h-[90px] max-h-[480px] overflow-y-auto resize-y custom-scrollbar"
                style={{ resize: 'vertical' }}
              >
                {item.desc}
              </div>
            ) : (
              <p className="text-xs text-slate-400 italic bg-white/[0.02] p-3 rounded-xl border border-white/5">
                Herhangi bir konu veya açıklama girilmemiş.
              </p>
            )}
          </div>

          {/* 4. Karakterler & Kadro: Yalnızca Karakter Varsa Gösterilir */}
          {hasCharacters && (
            <>
              {/* Ayraç */}
              <div className="border-t border-white/10 my-1" />

              <div className="space-y-2.5 pt-1">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-sky-400" />
                  <span className="text-xs uppercase font-bold tracking-wider text-slate-200">
                    {isBook ? 'Karakterler' : 'Karakterler & Kadro'}
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 font-semibold">
                    {item.characters?.length}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {item.characters?.map((c, i) => (
                    <div
                      key={i}
                      onClick={() => setSelectedCharIndex(i)}
                      className="p-2 rounded-xl bg-white/[0.03] border border-white/10 flex items-center gap-2.5 hover:bg-white/[0.07] hover:border-white/20 transition-all cursor-pointer group"
                      title="Karakter detayını görüntüle"
                    >
                      {/* Karakter Görseli */}
                      {c.image ? (
                        <div className="relative shrink-0 w-10 h-10 rounded-lg overflow-hidden">
                          <img
                            src={c.image}
                            alt={c.name}
                            className="w-10 h-10 rounded-lg object-cover border border-white/15 bg-black/40 transition-transform duration-200 group-hover:scale-105"
                          />
                        </div>
                      ) : (
                        <div className="w-10 h-10 rounded-lg border border-white/10 bg-white/[0.03] flex items-center justify-center text-slate-500 shrink-0">
                          <Users className="w-4 h-4 text-slate-500" />
                        </div>
                      )}

                      <div className="flex-1 min-w-0 flex flex-col justify-center">
                        <span className="text-xs font-bold text-slate-100 group-hover:text-white truncate">
                          {c.name}
                        </span>
                        {c.actor && (
                          <span className="text-[11px] text-sky-300 truncate mt-0.5">
                            {c.actor}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* Beğenilen Sözler / Alıntılar (tüm türler; kitapta Sayfa, oyun/medyada Kim dedi) */}
          {item.quotes && item.quotes.length > 0 && (
            <>
              <div className="border-t border-white/10 my-1" />
              <div className="space-y-2.5 pt-1">
                <div className="flex items-center gap-2">
                  <Quote className="w-4 h-4 text-amber-400" />
                  <span className="text-xs uppercase font-bold tracking-wider text-slate-200">
                    Beğenilen Sözler / Alıntılar
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-semibold">
                    {item.quotes.length}
                  </span>
                </div>
                <div className="space-y-2 max-h-56 overflow-y-auto custom-scrollbar pr-1">
                  {item.quotes.map((q, idx) => (
                    <div
                      key={q.id || idx}
                      className="p-3 rounded-xl bg-white/[0.03] border border-white/10 hover:border-amber-500/30 transition-all text-xs leading-relaxed text-slate-200 flex flex-col gap-1.5"
                    >
                      <p className="italic text-slate-200 whitespace-pre-wrap">“{q.text}”</p>
                      {q.page !== undefined && String(q.page).trim() !== '' && (
                        <span className="self-end text-[10px] font-semibold text-amber-300/90 px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/20">
                          {isBook ? `Sayfa ${q.page}` : `— ${q.page}`}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* 5. ✍️ KİŞİSEL İNCELEME & YORUM (Yalnızca yorum girilmişse gösterilir - Sıfır Kalabalık Kuralı) */}
          {item.review && item.review.trim().length > 0 && (
            <>
              <div className="border-t border-white/10 my-1" />
              <div id="preview-review-section-desktop" className="space-y-2 pt-1">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <PenTool className="w-3.5 h-3.5 text-amber-400" />
                    <span className="text-xs uppercase font-bold tracking-wider text-amber-300">
                      YORUM
                    </span>
                  </div>
                  {item.reviewDate && (
                    <span className="text-[11px] font-medium text-slate-400 flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-slate-500" />
                      <span>{formatReviewDate(item.reviewDate)}</span>
                    </span>
                  )}
                </div>
                <div
                  id="preview-review-box-desktop"
                  className="relative p-3.5 sm:p-4 rounded-xl bg-gradient-to-br from-amber-500/[0.05] to-amber-950/[0.10] border border-amber-500/30 text-xs sm:text-sm text-slate-200 leading-relaxed whitespace-pre-wrap pl-4 border-l-4 border-l-amber-500/80 shadow-[0_4px_20px_rgba(251,191,36,0.04)]"
                >
                  <p className="font-normal italic text-slate-200">
                    {item.review.trim()}
                  </p>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Series Popover with collision detection on desktop */}
        {showSeriesPopover && desktopPopoverStyle.top && renderSeriesPopover(false)}
      </div>

      {/* ===================== MOBILE VIEW (3D Flip Kart Deneyimi) ===================== */}
      <div
        id="item-detail-mobile-container"
        onClick={(e) => e.stopPropagation()}
        className="block md:hidden relative w-full max-w-[340px] h-[540px] mx-auto select-none"
      >
        {/* Floating Action Buttons at top-right (Series button to the left of X) */}
        <div className="absolute -top-11 right-0 z-40 flex items-center gap-2">
          {hasOtherSeriesItems && (
            <div className="relative flex items-center" ref={mobileSeriesRef}>
              <button
                type="button"
                id="series-connected-icon-mobile-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowSeriesPopover(!showSeriesPopover);
                }}
                className={`relative p-2 rounded-full border transition-all cursor-pointer flex items-center justify-center shadow-lg animate-series-icon-pop ${
                  showSeriesPopover
                    ? 'bg-indigo-600 text-white border-indigo-400 shadow-indigo-500/40'
                    : 'bg-black/70 hover:bg-indigo-600/30 border-indigo-500/50 hover:border-indigo-400 text-indigo-300 hover:text-white'
                }`}
                title={`${item.seriesName} Serisi (${seriesItems.length} Yapım)`}
                aria-label="Bağlantılı Yapımlar"
              >
                <Layers className="w-4 h-4 text-indigo-400" />
                <span className="absolute -top-1 -right-1 flex h-4 min-w-4 px-1 items-center justify-center rounded-full bg-indigo-600 text-[9px] font-bold text-white shadow ring-1 ring-black/50">
                  {seriesItems.length}
                </span>
              </button>
            </div>
          )}

          <div className="flex items-center bg-black/60 backdrop-blur-md border border-white/15 rounded-full p-1 shadow-lg">
            <button
              id="close-preview-mobile-btn"
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
              title="Kapat"
              className="relative p-1.5 rounded-full text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer flex items-center justify-center before:absolute before:-inset-3 before:content-['']"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 3D Flippable Card Core */}
        <div
          id="item-mobile-flip-card"
          onClick={() => setIsFlipped(!isFlipped)}
          style={{
            transformStyle: 'preserve-3d',
            WebkitTransformStyle: 'preserve-3d',
            transform: isFlipped ? 'perspective(1200px) rotateY(180deg)' : 'perspective(1200px) rotateY(0deg)',
            transition: 'transform 0.6s cubic-bezier(0.25, 1, 0.5, 1)',
            willChange: 'transform',
          }}
          className="relative w-full h-full cursor-pointer select-none"
        >
          {/* FRONT FACE */}
          <div
            style={{
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
              transform: 'rotateY(0deg) translateZ(1px)',
              WebkitTransform: 'rotateY(0deg) translateZ(1px)',
              pointerEvents: isFlipped ? 'none' : 'auto',
            }}
            className="absolute inset-0 w-full h-full rounded-2xl overflow-hidden bg-[#10141f] border border-white/20 shadow-2xl shadow-black flex flex-col justify-between"
          >
            {/* Poster Background */}
            <div className="absolute inset-0 z-0">
              {item.thumbnail ? (
                <img
                  src={item.thumbnail}
                  alt={item.title}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center">
                  <span
                    onClick={isOrbitEligible ? handleTitleTripleClick : () => setIsFlipped((prev) => !prev)}
                    className={`text-xl font-bold leading-snug drop-shadow select-none pointer-events-auto ${
                      isOrbitEligible ? 'cursor-pointer active:scale-95 transition-transform' : 'cursor-pointer'
                    }`}
                    style={{ color: baseColor }}
                  >
                    {item.title}
                  </span>
                  <span className="text-xs text-slate-400 mt-2">Görsel Yok</span>
                </div>
              )}
              {/* Çok hafif, posteri karartmayan doğal dokunuş (Vinyet yumuşatıldı) */}
              <div className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-black/25 pointer-events-none" />

              {/* Rozet Arka Planı: Yumuşak Tül Gölge Yastığı (Yalnızca rozet varsa ve rozet adedine göre dinamik uzar) */}
              {assignedBadges.length > 0 && (
                <div
                  className={`absolute top-0 right-0 pointer-events-none z-10 transition-all duration-300 ${
                    assignedBadges.length === 1
                      ? (!isPlanned && item.rating > 0 ? 'h-[96px]' : 'h-[70px]')
                      : assignedBadges.length === 2
                      ? (!isPlanned && item.rating > 0 ? 'h-[156px]' : 'h-[130px]')
                      : assignedBadges.length === 3
                      ? (!isPlanned && item.rating > 0 ? 'h-[216px]' : 'h-[190px]')
                      : (!isPlanned && item.rating > 0 ? 'h-[276px]' : 'h-[250px]')
                  } w-[65px]`}
                  style={{
                    background:
                      'radial-gradient(ellipse at 100% 0%, rgba(0,0,0,0.40) 0%, rgba(0,0,0,0.20) 35%, rgba(0,0,0,0.04) 60%, rgba(0,0,0,0) 80%, transparent 100%)',
                  }}
                />
              )}
            </div>

            {/* Front Top Badges */}
            <div className="relative z-10 p-3.5 flex items-start justify-between gap-2">
              {/* Sol Üst: Yalnızca İzlenme / Tamamlama Tarihi (Hidden for -ecek and -yor) */}
              <div className="flex flex-col items-start gap-1.5">
                {Boolean(displayDate) && (
                  <span className="px-2.5 py-1 rounded-lg bg-black/80 backdrop-blur-md border border-white/20 text-[11px] font-semibold text-slate-200 shadow">
                    {displayDate}
                  </span>
                )}
              </div>

              {/* Sağ Üst: Puan ve Altında Dikey Asılı Özel Rozetler */}
              <div className="flex flex-col items-center gap-[7px] z-20">
                {!isPlanned && item.rating > 0 && (
                  <span className="px-2.5 py-1 rounded-lg bg-black/85 backdrop-blur-md border border-amber-500/50 text-xs font-black text-amber-300 flex items-center gap-1 shadow">
                    <RatingBadgeIcon
                      type={viewSettings?.ratingIcon}
                      className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0"
                    />
                    {item.rating}
                  </span>
                )}

                {/* Custom Badges (Maksimum 4 rozet, Puan ile dikey eksende ortalı) */}
                {assignedBadges.length > 0 && (
                  <div className="flex flex-col items-center gap-[12px]">
                    {assignedBadges.map((badge) => {
                      const colorOpt = getBadgeColorOption(badge.color);
                      const isGlowActive = viewSettings?.badgeGlowEnabled !== false;
                      const isMobileActive = activeMobileBadgeId === badge.id;

                      return (
                        <div
                          key={badge.id}
                          id={`mobile-preview-badge-${item.id}-${badge.id}`}
                          onClick={(e) => handleBadgeClick(e, badge)}
                          className="group/badge relative cursor-pointer"
                        >
                          {/* Rozet Saf Şeffaf Madalya (Mobil detay vitrini: 52px madalya boyutu) */}
                          <div
                            className={`w-[52px] h-[52px] flex items-center justify-center transition-all duration-200 ease-out select-none active:scale-95 ${
                              isMobileActive ? 'scale-115' : ''
                            }`}
                          >
                            <img
                              src={badge.iconData}
                              alt={badge.name}
                              className="w-full h-full object-contain select-none transition-all duration-200"
                              style={{
                                transform: badge.scale && badge.scale !== 1 ? `scale(${badge.scale})` : undefined,
                                filter: isGlowActive
                                  ? (isMobileActive
                                      ? `drop-shadow(0 0 2px rgba(0,0,0,0.98)) drop-shadow(0 0 4px rgba(0,0,0,0.85)) drop-shadow(0 0 12px ${colorOpt.hex}) drop-shadow(0 0 22px ${colorOpt.hex}95) drop-shadow(0 3px 6px rgba(0,0,0,0.95))`
                                      : `drop-shadow(0 0 2px rgba(0,0,0,0.98)) drop-shadow(0 0 4px rgba(0,0,0,0.85)) drop-shadow(0 0 8px ${colorOpt.hex}) drop-shadow(0 2px 5px rgba(0,0,0,0.85))`)
                                  : 'drop-shadow(0 0 2px rgba(0,0,0,0.98)) drop-shadow(0 0 4px rgba(0,0,0,0.85)) drop-shadow(0 2px 5px rgba(0,0,0,0.85))',
                              }}
                              loading="lazy"
                            />
                          </div>

                          {/* Sola Doğru Açılan Unvan Balonu (Tooltip) */}
                          <div
                            className={`absolute right-full top-1/2 -translate-y-1/2 mr-2 pointer-events-none transition-all duration-200 z-50 whitespace-nowrap ${
                              isMobileActive
                                ? 'opacity-100 scale-100 translate-x-0'
                                : 'opacity-0 scale-95 translate-x-1'
                            }`}
                          >
                            <div
                              className="relative px-2.5 py-1 rounded-lg bg-[#0d111a]/95 border text-left shadow-2xl backdrop-blur-xl flex items-center gap-1.5"
                              style={{
                                borderColor: isGlowActive ? `${colorOpt.hex}88` : 'rgba(255, 255, 255, 0.25)',
                                boxShadow: isGlowActive
                                  ? `0 10px 25px -3px rgba(0, 0, 0, 0.85), 0 0 12px ${colorOpt.hex}45`
                                  : '0 10px 25px -3px rgba(0, 0, 0, 0.85)',
                              }}
                            >
                              {/* Küçük ok işareti (sağa dönük) */}
                              <div
                                className="absolute -right-1 top-1/2 -translate-y-1/2 w-2 h-2 rotate-45 bg-[#0d111a]/95 border-t border-r"
                                style={{
                                  borderColor: isGlowActive ? `${colorOpt.hex}88` : 'rgba(255, 255, 255, 0.25)',
                                }}
                              />

                              {/* Rozet Unvan Metni */}
                              <span
                                className="text-[11px] font-bold tracking-tight max-w-[160px] truncate"
                                style={{
                                  color: isGlowActive ? colorOpt.hex : '#f1f5f9',
                                  textShadow: isGlowActive ? `0 0 8px ${colorOpt.hex}60` : undefined,
                                }}
                              >
                                {badge.name}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Alt Kısım: Kartın Adı (Ortalanmış ve Daha Büyük) ve Alt Rozetler */}
            {(() => {
              const hasGameBottomBadges = isGame && Boolean(
                (item.hours !== undefined && item.hours > 0) ||
                (item.status && renderGameStatusIcon(item.status)) ||
                item.anki ||
                (item.achPercent !== null && item.achPercent !== undefined && item.achPercent > 0)
              );
              const hasMediaBottomBadges = !isGame && !isBook && Boolean(
                item.watching || item.following || item.dropped || item.anki
              );
              const hasBookBottomBadges = isBook && Boolean(
                item.reading || item.dropped || item.anki || (item.pageCount !== undefined && item.pageCount > 0) ||
                (item.inLibrary && (item.bookStatus === 'Okunacak' || item.toRead))
              );
              const hasBottomBadges = hasGameBottomBadges || hasMediaBottomBadges || hasBookBottomBadges;

              return (
                <div className="relative z-20 mt-auto w-full pt-12 pb-3.5 px-3.5 bg-gradient-to-t from-black/95 via-black/65 to-transparent rounded-b-2xl pointer-events-none flex flex-col items-center">
                  {/* Kart Başlığı: Ortalanmış ve %10 Daha Büyük */}
                  <h3
                    onClick={isOrbitEligible ? handleTitleTripleClick : () => setIsFlipped((prev) => !prev)}
                    className={`text-[20px] sm:text-[22px] font-extrabold text-white leading-snug drop-shadow-lg line-clamp-2 text-center w-full px-2 pointer-events-auto select-none cursor-pointer ${
                      isOrbitEligible ? 'active:scale-95 transition-transform' : ''
                    } ${
                      hasBottomBadges ? 'mb-3' : ''
                    }`}
                  >
                    {item.title}
                  </h3>

                  {/* Kitap Kartları İçin Alt Panel: Sol Altta Okunuyor / Bırakıldı, Sağ Altta Varsa Sayfa Sayısı + Anki */}
                  {isBook && hasBookBottomBadges && (
                    <div className="w-full flex items-center justify-between pointer-events-auto">
                      <div className="flex items-center gap-1.5">
                        {item.reading && (
                          <div
                            title="Şu an okunuyor..."
                            className="w-[26px] h-[26px] rounded-lg bg-blue-950/85 backdrop-blur-md border border-blue-400/40 text-blue-300 shadow flex items-center justify-center shrink-0"
                          >
                            <BookOpen className="w-3.5 h-3.5 text-blue-400" />
                          </div>
                        )}
                        {item.dropped && (
                          <div
                            title="Yarım Bırakıldı"
                            className="w-[26px] h-[26px] rounded-lg bg-rose-950/85 backdrop-blur-md border border-rose-400/40 text-rose-300 shadow flex items-center justify-center shrink-0"
                          >
                            <PauseCircle className="w-3.5 h-3.5 text-rose-400" />
                          </div>
                        )}
                        {item.inLibrary && (item.bookStatus === 'Okunacak' || item.toRead) && (
                          <div
                            title="Kütüphanede"
                            className="w-[26px] h-[26px] rounded-lg bg-amber-950/85 backdrop-blur-md border border-amber-400/40 text-amber-300 shadow flex items-center justify-center shrink-0"
                          >
                            <Library className="w-3.5 h-3.5 text-amber-400" />
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {Boolean(item.anki) && (
                          <div
                            title="Anki Destesine Eklendi"
                            className="w-[26px] h-[26px] rounded-lg bg-emerald-950/85 backdrop-blur-md border border-emerald-400/40 text-emerald-300 shadow flex items-center justify-center pointer-events-auto shrink-0"
                          >
                            <Layers className="w-3.5 h-3.5 text-emerald-400" />
                          </div>
                        )}
                        {item.pageCount !== undefined && item.pageCount > 0 && (
                          <div
                            title={`Sayfa Sayısı: ${item.pageCount}`}
                            className="h-[26px] px-2 rounded-lg bg-black/85 backdrop-blur-md border border-white/20 text-[11px] font-semibold text-slate-200 shadow flex items-center justify-center shrink-0"
                          >
                            <span>{item.pageCount}s</span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Oyun Kartları İçin Alt Panel: Sol Altta Saat + Durum İkonu, Sağ Altta Varsa Anki + Başarım */}
                  {isGame && hasGameBottomBadges && (
                    <div className="w-full flex items-center justify-between pointer-events-auto">
                      {/* Sol Alt: Oynama Saati + Hemen Sağında Durum İkonu */}
                      <div className="flex items-center gap-1.5">
                        {item.hours !== undefined && item.hours > 0 && (
                          <div className="h-[26px] px-2 rounded-lg bg-black/85 backdrop-blur-md border border-white/20 text-[11px] font-semibold text-slate-200 flex items-center gap-1 shadow shrink-0">
                            <Clock className="w-3 h-3 text-slate-400" />
                            <span>{item.hours}s</span>
                          </div>
                        )}
                        {item.status && renderGameStatusIcon(item.status) && (
                          <div
                            title={item.status}
                            className={`w-[26px] h-[26px] rounded-lg backdrop-blur-md shadow flex items-center justify-center shrink-0 ${
                              item.status === 'Yarım Bırakıldı'
                                ? 'bg-rose-950/85 border border-rose-400/40 text-rose-300'
                                : 'bg-black/85 border border-white/20'
                            }`}
                          >
                            {renderGameStatusIcon(item.status)}
                          </div>
                        )}
                      </div>

                      {/* Sağ Alt: Varsa Anki Rozeti + Hemen Sağında Başarım Yüzdesi */}
                      <div className="flex items-center gap-1.5">
                        {Boolean(item.anki) && (
                          <div
                            title="Anki Destesine Eklendi"
                            className="w-[26px] h-[26px] rounded-lg bg-emerald-950/85 backdrop-blur-md border border-emerald-400/40 text-emerald-300 shadow flex items-center justify-center shrink-0"
                          >
                            <Layers className="w-3.5 h-3.5 text-emerald-400" />
                          </div>
                        )}
                        {item.achPercent !== null && item.achPercent !== undefined && item.achPercent > 0 && (
                          <div className="h-[26px] px-2 rounded-lg bg-emerald-950/85 backdrop-blur-md border border-emerald-400/40 text-[11px] font-bold text-emerald-300 shadow flex items-center justify-center shrink-0">
                            <span>%{item.achPercent}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Medya Kartları İçin Alt Panel: Sol Altta Durum Rozetleri, Sağ Altta Varsa Anki Rozeti */}
                  {!isGame && !isBook && hasMediaBottomBadges && (
                    <div className="w-full flex items-center justify-between pointer-events-auto">
                      {/* Sol Alt: Durum İkonu (İzleniyor / Takip / Bırakıldı) */}
                      <div className="flex items-center gap-1.5">
                        {item.watching && (
                          <div
                            title="İzleniyor"
                            className="w-[26px] h-[26px] rounded-lg bg-cyan-950/85 backdrop-blur-md border border-cyan-400/40 text-cyan-300 shadow flex items-center justify-center shrink-0"
                          >
                            <Tv className="w-3.5 h-3.5 text-cyan-400" />
                          </div>
                        )}
                        {item.following && (
                          <div
                            className="w-[26px] h-[26px] rounded-lg bg-black/85 backdrop-blur-md border border-white/20 shadow flex items-center justify-center cursor-pointer pointer-events-auto shrink-0"
                            onClick={(e) => {
                              if (hasFollowInfo) {
                                e.stopPropagation();
                                setShowAnnouncementModal(true);
                              }
                            }}
                          >
                            <FollowBadge
                              id={`mobile-preview-badge-following-${item.id}`}
                              hasFollowInfo={hasFollowInfo}
                              model={followModel.id}
                              color={followColor.id}
                              badgeStyle="default"
                            />
                          </div>
                        )}
                        {item.dropped && (
                          <div
                            title="Yarım Bırakıldı"
                            className="w-[26px] h-[26px] rounded-lg bg-rose-950/85 backdrop-blur-md border border-rose-400/40 text-rose-300 shadow flex items-center justify-center shrink-0"
                          >
                            <PauseCircle className="w-3.5 h-3.5 text-rose-400" />
                          </div>
                        )}
                      </div>

                      {/* Sağ Alt: Varsa Anki Rozeti */}
                      <div className="flex items-center gap-1.5">
                        {Boolean(item.anki) && (
                          <div
                            title="Anki Destesine Eklendi"
                            className="w-[26px] h-[26px] rounded-lg bg-emerald-950/85 backdrop-blur-md border border-emerald-400/40 text-emerald-300 shadow flex items-center justify-center pointer-events-auto shrink-0"
                          >
                            <Layers className="w-3.5 h-3.5 text-emerald-400" />
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>

          {/* BACK FACE */}
          <div
            style={{
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
              transform: 'rotateY(180deg) translateZ(1px)',
              WebkitTransform: 'rotateY(180deg) translateZ(1px)',
              pointerEvents: isFlipped ? 'auto' : 'none',
            }}
            className="absolute inset-0 w-full h-full rounded-2xl overflow-hidden bg-[#10141f] border border-white/20 shadow-2xl shadow-black flex flex-col p-4 justify-between"
          >
            {/* Header info */}
            <div className="border-b border-white/10 pb-2.5 shrink-0">
              {/* Üst Satır: Kart Adı (Sola Yaslı) & Minimal Yapım Yılı Rozeti (Sağa Yaslı) */}
              <div className="flex items-start justify-between gap-2">
                <h4 className="text-base font-bold text-white leading-snug line-clamp-2 text-left flex-1 min-w-0">
                  {item.title}
                </h4>

                {/* Zarif, minimal ve ince Yapım / Basım Yılı Rozeti */}
                {item.releaseYear ? (
                  <div className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/[0.06] border border-white/10 text-[11px] font-medium text-slate-200 shrink-0 shadow-xs">
                    <span className="text-slate-400 text-[10px]">{isBook ? 'Basım:' : 'Yapım:'}</span>
                    <span className="font-semibold text-slate-100 text-[11px]">{formatReleaseYear(item.releaseYear)}</span>
                  </div>
                ) : null}
              </div>

              {/* Kitap İçin: Yazar, Çevirmen & Yayınevi (Tek Satır) */}
              {isBook && ((item.author && item.author.length > 0) || (item.publisher && item.publisher.length > 0) || (item.translator && item.translator.length > 0)) && (
                <div className="flex flex-col gap-1 mt-2">
                  {item.author && item.author.length > 0 && (
                    <div className="flex items-center gap-1.5 text-[11px]">
                      <span className="text-slate-400 font-semibold shrink-0 text-[10px]">Yazar:</span>
                      <div className="px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/20 text-amber-300 flex items-center gap-1 font-medium text-[10px]">
                        <PenTool className="w-2.5 h-2.5 text-amber-400 shrink-0" />
                        <span className="truncate max-w-[200px]">{item.author.join(', ')}</span>
                      </div>
                    </div>
                  )}

                  {/* Çevirmen, Yayınevi: Tek Satırda */}
                  {((item.translator && item.translator.length > 0) || (item.publisher && item.publisher.length > 0)) && (
                    <div className="flex items-center gap-1.5 text-[11px] min-w-0">
                      <span className="text-slate-400 font-semibold shrink-0 text-[10px]">
                        {item.translator && item.translator.length > 0 && item.publisher && item.publisher.length > 0
                          ? 'Çevirmen, Yayınevi:'
                          : item.translator && item.translator.length > 0
                          ? 'Çevirmen:'
                          : 'Yayınevi:'}
                      </span>
                      <div className="px-2 py-0.5 rounded-md bg-purple-500/10 border border-purple-500/20 text-purple-200 flex items-center gap-1 font-medium text-[10px] min-w-0 truncate">
                        {item.translator && item.translator.length > 0 && (
                          <span className="flex items-center gap-1 text-sky-300 truncate">
                            <Globe className="w-2.5 h-2.5 text-sky-400 shrink-0" />
                            <span className="truncate max-w-[110px]">{item.translator.join(', ')}</span>
                          </span>
                        )}
                        {item.translator && item.translator.length > 0 && item.publisher && item.publisher.length > 0 && (
                          <span className="text-slate-500 shrink-0">,</span>
                        )}
                        {item.publisher && item.publisher.length > 0 && (
                          <span className="flex items-center gap-1 text-purple-300 truncate">
                            <Building2 className="w-2.5 h-2.5 text-purple-400 shrink-0" />
                            <span className="truncate max-w-[110px]">{item.publisher.join(', ')}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Başlık altında Medya için Firma ve Yönetmen (2 Ayrı Satır), Oyun için Geliştirici (Tek Satır) */}
              {((!isGame && !isBook && ((item.firm && item.firm.length > 0) || (item.director && item.director.length > 0))) ||
                (isGame && item.developer && item.developer.length > 0)) && (
                <div className="flex flex-col gap-1.5 mt-2">
                  {/* Satır 1: Firma (Medya) */}
                  {!isGame && !isBook && item.firm && item.firm.length > 0 && (
                    <div className="flex items-center gap-1.5 text-[11px]">
                      <span className="text-slate-400 font-semibold shrink-0 text-[10px]">Firma:</span>
                      <div className="px-2 py-0.5 rounded-md bg-purple-500/10 border border-purple-500/20 text-purple-300 flex items-center gap-1 font-medium text-[10px]">
                        <Building2 className="w-2.5 h-2.5 text-purple-400 shrink-0" />
                        <span className="truncate max-w-[200px]">{item.firm.join(', ')}</span>
                      </div>
                    </div>
                  )}

                  {/* Satır 2: Yönetmen (Medya) */}
                  {!isGame && !isBook && item.director && item.director.length > 0 && (
                    <div className="flex items-center gap-1.5 text-[11px]">
                      <span className="text-slate-400 font-semibold shrink-0 text-[10px]">Yönetmen:</span>
                      <div className="px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/20 text-amber-300 flex items-center gap-1 font-medium text-[10px]">
                        <Clapperboard className="w-2.5 h-2.5 text-amber-400 shrink-0" />
                        <span className="truncate max-w-[200px]">{item.director.join(', ')}</span>
                      </div>
                    </div>
                  )}

                  {/* Tek Satır: Geliştirici (Oyun) */}
                  {isGame && item.developer && item.developer.length > 0 && (
                    <div className="flex items-center gap-1.5 text-[11px]">
                      <span className="text-slate-400 font-semibold shrink-0 text-[10px]">Geliştirici:</span>
                      <div className="px-2 py-0.5 rounded-md bg-purple-500/10 border border-purple-500/20 text-purple-300 flex items-center gap-1 font-medium text-[10px]">
                        <Building2 className="w-2.5 h-2.5 text-purple-400 shrink-0" />
                        <span className="truncate max-w-[200px]">{item.developer.join(', ')}</span>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Scrollable Center: Desc + Quotes + Characters + Genres (Scrollbar gizli, parmakla kaydırılır) */}
            <div className="flex-1 overflow-y-auto no-scrollbar my-2.5 space-y-3 text-left">
              {/* Konu */}
              <div>
                <span className="block text-[10px] uppercase font-bold tracking-wider text-slate-400 mb-1">
                  KONUSU
                </span>
                <p className="text-xs text-slate-200 leading-relaxed bg-white/[0.03] p-2.5 rounded-xl border border-white/5 whitespace-pre-wrap">
                  {item.desc?.trim() || 'Açıklama bulunmuyor.'}
                </p>
              </div>

              {/* Karakterler (Yalnızca Karakter Varsa Gösterilir) */}
              {hasCharacters && (
                <div>
                  <span className="block text-[10px] uppercase font-bold tracking-wider text-slate-400 mb-1 flex items-center gap-1">
                    <Users className="w-3 h-3 text-sky-400" /> {isBook ? 'Karakterler' : 'Karakterler & Kadro'}
                  </span>
                  <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
                    {item.characters?.map((c, i) => (
                      <div
                        key={i}
                        className="p-1.5 rounded-lg bg-white/[0.04] border border-white/10 flex items-center gap-1.5 sm:gap-2 text-xs transition-colors cursor-pointer min-w-0"
                      >
                        {/* YALNIZCA RESME TIKLANIRSA: Lightbox açılır ve kart KESİNLİKLE DÖNMEZ (e.stopPropagation) */}
                        <div
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedCharIndex(i);
                          }}
                          className="shrink-0 cursor-pointer active:scale-95 transition-transform"
                          title="Büyük resmi aç"
                        >
                          <CharacterThumbnail character={c} />
                        </div>

                        {/* İSİM VE OYUNCU (Karakter adının altında, emoji olmadan yer alır) */}
                        <div className="flex-1 min-w-0 flex flex-col justify-center overflow-hidden">
                          <span className="font-bold text-slate-200 text-[11px] truncate leading-tight">
                            {c.name}
                          </span>
                          {c.actor && (
                            <span className="text-[10px] text-sky-300/90 truncate leading-tight mt-0.5" title={c.actor}>
                              {c.actor}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Beğenilen Sözler / Alıntılar (tüm türler; kitapta Sayfa, oyun/medyada Kim dedi) */}
              {item.quotes && item.quotes.length > 0 && (
                <div>
                  <span className="block text-[10px] uppercase font-bold tracking-wider text-slate-400 mb-1 flex items-center gap-1">
                    <Quote className="w-3 h-3 text-amber-400" /> Beğenilen Sözler / Alıntılar ({item.quotes.length})
                  </span>
                  <div className="space-y-1.5">
                    {item.quotes.map((q, idx) => (
                      <div
                        key={q.id || idx}
                        className="p-2 rounded-lg bg-white/[0.03] border border-white/10 text-xs leading-relaxed flex flex-col gap-1"
                      >
                        <p className="italic text-slate-200 text-[11px] whitespace-pre-wrap">“{q.text}”</p>
                        {q.page !== undefined && String(q.page).trim() !== '' && (
                          <span className="self-end text-[9px] font-semibold text-amber-300/90 px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/20">
                            {isBook ? `Sayfa ${q.page}` : `— ${q.page}`}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Türler (Mobil için Karakterlerin Altında) */}
              {item.genre && item.genre.length > 0 && (
                <div className="pt-0.5">
                  <span className="block text-[10px] uppercase font-bold tracking-wider text-slate-400 mb-1 flex items-center gap-1">
                    <Tags className="w-3 h-3 text-emerald-400" /> Türler
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {item.genre.map((g) => (
                      <span
                        key={g}
                        className="px-2 py-0.5 rounded-md bg-white/[0.06] border border-white/10 text-slate-300 text-[10px] font-medium"
                      >
                        {g}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Oyuncular / Seslendirme (Mobil için Türler'in Altında) */}
              {!isGame && !isBook && item.actors && item.actors.length > 0 && (
                <div className="pt-0.5">
                  <span className="block text-[10px] uppercase font-bold tracking-wider text-slate-400 mb-1 flex items-center gap-1">
                    <Users className="w-3 h-3 text-sky-400" /> Oyuncular / Seslendirme
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {item.actors.map((actor) => (
                      <span
                        key={actor}
                        className="px-2 py-0.5 rounded-md bg-white/[0.06] border border-white/10 text-slate-300 text-[10px] font-medium"
                      >
                        {actor}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Kitap Formatı (Ciltli / Ciltsiz vb. - Türler Altında) */}
              {isBook && item.format && (
                <div className="pt-0.5">
                  <span className="block text-[10px] uppercase font-bold tracking-wider text-slate-400 mb-1 flex items-center gap-1">
                    <BookOpen className="w-3 h-3 text-indigo-400" /> Format
                  </span>
                  <div className="flex items-center">
                    <span className="px-2 py-0.5 rounded-md bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 text-[10px] font-medium flex items-center gap-1">
                      📖 {item.format}
                    </span>
                  </div>
                </div>
              )}

              {/* ✍️ KİŞİSEL İNCELEME & YORUM (Yalnızca yorum girilmişse gösterilir - Sayfanın En Altında Kapanış) */}
              {item.review && item.review.trim().length > 0 && (
                <div id="preview-review-section-mobile" className="space-y-1.5 pt-0.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-amber-300 flex items-center gap-1.5">
                      <PenTool className="w-3 h-3 text-amber-400" /> YORUM
                    </span>
                    {item.reviewDate && (
                      <span className="text-[9px] font-medium text-slate-400">
                        {formatReviewDate(item.reviewDate)}
                      </span>
                    )}
                  </div>
                  <div
                    id="preview-review-box-mobile"
                    className="p-3 rounded-xl bg-gradient-to-br from-amber-500/[0.05] to-amber-950/[0.10] border border-amber-500/30 text-xs text-slate-200 leading-relaxed whitespace-pre-wrap pl-3 border-l-3 border-l-amber-500/80"
                  >
                    <p className="font-normal italic text-slate-200">
                      {item.review.trim()}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Mobile Series Popover: Aligned with top edge of card, fitted inside the card container */}
        {showSeriesPopover && renderSeriesPopover(true)}
      </div>

      {/* ===================== KARAKTER DETAY LIGHTBOX (Sinematik Açılır Pencere) ===================== */}
      {selectedCharacter && typeof document !== 'undefined' && createPortal(
        <div
          id="character-lightbox-overlay"
          onTouchStart={(e) => {
            touchStartXRef.current = e.touches[0].clientX;
            touchStartYRef.current = e.touches[0].clientY;
            wasSwipeRef.current = false;
          }}
          onTouchMove={(e) => {
            if (touchStartXRef.current === null || touchStartYRef.current === null) return;
            const diffX = e.touches[0].clientX - touchStartXRef.current;
            const diffY = e.touches[0].clientY - touchStartYRef.current;
            if (Math.abs(diffX) > 15 && Math.abs(diffX) > Math.abs(diffY)) {
              wasSwipeRef.current = true;
            }
          }}
          onTouchEnd={(e) => {
            if (touchStartXRef.current === null) return;
            const touchEndX = e.changedTouches[0].clientX;
            const touchEndY = e.changedTouches[0].clientY;
            const diffX = touchEndX - touchStartXRef.current;
            const diffY = touchEndY - (touchStartYRef.current ?? 0);
            touchStartXRef.current = null;
            touchStartYRef.current = null;

            if (Math.abs(diffX) > 35 && Math.abs(diffX) > Math.abs(diffY)) {
              wasSwipeRef.current = true;
              if (diffX < 0) {
                // Sola kaydırma (Swipe Left) -> Sonraki karakter
                goToNextCharacter();
              } else {
                // Sağa kaydırma (Swipe Right) -> Önceki karakter
                goToPrevCharacter();
              }
            }
          }}
          onClick={(e) => {
            if (wasSwipeRef.current) {
              wasSwipeRef.current = false;
              return;
            }
            e.stopPropagation();
            e.preventDefault();
            setSelectedCharIndex(null);
          }}
          className="fixed inset-0 z-[99999] flex items-center justify-center p-3 sm:p-6 bg-black/90 backdrop-blur-md animate-in fade-in duration-200 cursor-pointer select-none"
        >
          <div
            id="character-lightbox-card"
            onClick={(e) => {
              if (wasSwipeRef.current) {
                wasSwipeRef.current = false;
                e.stopPropagation();
                return;
              }
              e.stopPropagation();
            }}
            className="relative w-auto max-w-lg max-h-[90vh] rounded-2xl bg-[#111420] border border-white/20 shadow-2xl p-5 sm:p-6 flex flex-col items-center text-center space-y-4 animate-in zoom-in-95 duration-200 overflow-hidden cursor-default"
          >
            {/* Karakter Görseli (Tıklanınca Kapanır, Sola/Sağa Kaydırınca Resim Değişir) */}
            <div
              id="character-lightbox-image-clickable"
              onClick={(e) => {
                if (wasSwipeRef.current) {
                  wasSwipeRef.current = false;
                  e.stopPropagation();
                  return;
                }
                e.stopPropagation();
                e.preventDefault();
                setSelectedCharIndex(null);
              }}
              className="max-w-full max-h-[64vh] rounded-xl overflow-hidden border border-white/15 bg-black/60 shadow-2xl flex items-center justify-center relative p-0.5 cursor-pointer hover:border-white/30 active:scale-[0.99] transition-all"
              title="Kapatmak için dokunun"
            >
              <CharacterLightboxImage character={selectedCharacter} />
            </div>

            {/* Karakter Bilgileri */}
            <div className="space-y-1.5 w-full">
              <h3 className="text-xl font-black text-white tracking-wide leading-tight">
                {selectedCharacter.name}
              </h3>
              {selectedCharacter.actor && (
                <div className="inline-flex items-center px-3 py-1 rounded-full bg-sky-500/15 border border-sky-500/30 text-sky-300 text-xs font-semibold shadow-sm">
                  <span>{selectedCharacter.actor}</span>
                </div>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ===================== ANNOUNCEMENT / FOLLOW DETAILS DIALOG ===================== */}
      {showAnnouncementModal && typeof document !== 'undefined' && createPortal(
        <div
          id={`preview-announcement-backdrop-${item.id}`}
          className="fixed inset-0 z-[99999] flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={(e) => {
            e.stopPropagation();
            setShowAnnouncementModal(false);
          }}
        >
          <div
            id={`preview-announcement-modal-${item.id}`}
            className="relative w-full max-w-xl sm:max-w-2xl bg-[#111520] border border-sky-500/35 rounded-2xl p-5 sm:p-7 shadow-2xl text-left space-y-4 sm:space-y-5"
            onClick={(e) => e.stopPropagation()}
            style={{ boxShadow: '0 25px 60px -12px rgba(0,0,0,0.95), 0 0 35px rgba(56,189,248,0.18)' }}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2.5">
                  <span
                    className="p-2 rounded-xl border shrink-0 flex items-center justify-center"
                    style={{
                      backgroundColor: `${followColor.hex}18`,
                      borderColor: `${followColor.hex}35`,
                      color: followColor.hex,
                    }}
                  >
                    <BookmarkCheck className="w-4 h-4" />
                  </span>
                  <h3 className="text-base sm:text-lg font-bold text-white tracking-tight line-clamp-1">
                    {item.title}
                  </h3>
                </div>
                <p className="text-xs text-slate-400 pl-10">
                  Takip Gelişmeleri & Çıkış Bilgisi
                </p>
              </div>
              <button
                type="button"
                id={`btn-close-preview-announcement-${item.id}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setShowAnnouncementModal(false);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                title="Kapat (ESC)"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="space-y-3.5 max-h-[62vh] overflow-y-auto custom-scrollbar pr-1">
              {item.expectedDate?.trim() && (
                <div className="p-3.5 sm:p-4 rounded-xl bg-white/[0.04] border border-white/10 flex items-center gap-3.5">
                  <div className="p-2.5 rounded-lg bg-sky-500/10 text-sky-400 shrink-0">
                    <Calendar className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <span className="block text-[10px] uppercase font-bold tracking-wider text-slate-400">
                      Beklenen Çıkış / Dönem
                    </span>
                    <span className="text-sm sm:text-base font-semibold text-slate-100 break-words">
                      {item.expectedDate}
                    </span>
                  </div>
                </div>
              )}

              {item.followNotes?.trim() ? (
                <div className="p-4 sm:p-4.5 rounded-xl bg-white/[0.04] border border-white/10 space-y-2">
                  <span className="block text-[10px] uppercase font-bold tracking-wider text-slate-400">
                    Gelişme Notu & Açıklamalar
                  </span>
                  <p className="text-xs sm:text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">
                    {item.followNotes}
                  </p>
                </div>
              ) : (
                !item.expectedDate?.trim() && (
                  <p className="text-xs sm:text-sm text-slate-400 italic py-3 text-center">
                    Henüz kayıtlı bir çıkış tarihi veya gelişme notu bulunmuyor.
                  </p>
                )
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
