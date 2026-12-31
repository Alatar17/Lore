import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { ArchiveItem, Category, MainTabType, AnkiBlurBox, CustomBadge } from '../types';
import { toSearchText } from '../utils/searchText';
import { AnkiEditorModal } from './AnkiEditorModal';
import { ItemDetailModal } from './ItemDetailModal';
import { CustomDialog, DialogOptions } from './CustomDialog';
import { initAnkiCard, getAnkiFrontBadges } from '../utils/ankiUtils';
import {
  X,
  Search,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Layers,
  Image as ImageIcon,
  Tag,
  Film,
  Gamepad2,
  BookOpen,
  Edit3,
  ExternalLink,
  RotateCcw,
  Trash2,
  Check,
  ArrowLeft,
  Building2,
  Clapperboard,
  PenTool,
  Globe,
  Users,
} from 'lucide-react';

interface AnkiCardsModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: ArchiveItem[];
  categories: {
    media: Category[];
    game: Category[];
    book: Category[];
  };
  virtualTimeOffsetMs?: number;
  onUpdateItem?: (updatedItem: ArchiveItem) => void;
  // Full item save (same as the main screen's detail window): character file names, badge rule, poster refresh
  onSaveItemDetail?: (updatedItem: ArchiveItem) => void;
  onDeleteItem?: (id: string) => void;
  customBadges?: CustomBadge[];
}

type TabFilter = 'all' | 'media' | 'game' | 'book';

interface ActiveFilter {
  tab: TabFilter;
  catId?: string | null;
  sub?: string | null;
}

interface CardRowProps {
  item: ArchiveItem;
  isSelected: boolean;
  categoryLabel: string;
  onSelect: (id: string) => void;
}

/**
 * Pure memoized row component for list items.
 * Prevents re-rendering the entire list when only selectedItemId changes.
 */
const CardRow = React.memo<CardRowProps>(({ item, isSelected, categoryLabel, onSelect }) => {
  return (
    <div
      id={`anki-card-item-${item.id}`}
      onClick={() => onSelect(item.id)}
      className={`flex items-center gap-3 px-3.5 py-2.5 cursor-pointer transition-colors select-none ${
        isSelected
          ? 'bg-indigo-600/25 border-l-4 border-indigo-500 text-white shadow-sm'
          : 'hover:bg-white/[0.04] text-slate-300'
      }`}
    >
      {/* 24x32 Mini Poster */}
      <div className="w-6 h-8 rounded shrink-0 overflow-hidden bg-white/5 border border-white/10 flex items-center justify-center">
        {item.thumbnail ? (
          <img
            src={item.thumbnail}
            alt=""
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover"
          />
        ) : (
          <ImageIcon className="w-3 h-3 text-slate-500" />
        )}
      </div>

      {/* Title */}
      <div className="flex-1 min-w-0 pr-1">
        <div
          className={`text-xs font-semibold truncate ${
            isSelected ? 'text-white' : 'text-slate-200'
          }`}
        >
          {item.title}
        </div>
      </div>

      {/* Right-aligned category badge */}
      <div className="shrink-0 text-[10px] text-slate-400/80 font-medium max-w-[85px] truncate">
        {categoryLabel}
      </div>
    </div>
  );
});
CardRow.displayName = 'CardRow';

export const AnkiCardsModal: React.FC<AnkiCardsModalProps> = ({
  isOpen,
  onClose,
  items,
  categories,
  virtualTimeOffsetMs = 0,
  onUpdateItem,
  onSaveItemDetail,
  onDeleteItem,
  customBadges,
}) => {
  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<ActiveFilter>({ tab: 'all' });
  const [openDropdown, setOpenDropdown] = useState<'media' | 'game' | 'book' | null>(null);

  // Hover timeout ref for snappy 120ms desktop hover handling
  const hoverTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Selected card in the list
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);

  // Active image index for multi-image navigation (0 = Main thumbnail, 1..N = Extra scenes)
  const [activeImageIndex, setActiveImageIndex] = useState<number>(0);

  // Mobile navigation view: 'list' | 'detail' (for screens < 768px)
  const [mobileView, setMobileView] = useState<'list' | 'detail'>('list');

  // Blur preview toggle (true = blurs visible, false = revealed)
  const [isBlurHidden, setIsBlurHidden] = useState(false);

  // Modals & Dialog State
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [dialogOptions, setDialogOptions] = useState<DialogOptions | null>(null);

  // Keyboard navigation & search input refs
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listContainerRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpenDropdown(null);
      }
    };
    if (openDropdown) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [openDropdown]);

  // Cleanup hover timeout on unmount
  useEffect(() => {
    return () => {
      if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    };
  }, []);

  // Filter only items with anki === true
  const ankiItems = useMemo(() => {
    return items.filter((item) => item.anki === true);
  }, [items]);

  // Derive active category and subgroup tree strictly from items that have anki === true
  const dynamicCategoryTabs = useMemo(() => {
    const tabsConfig: { key: 'media' | 'game' | 'book'; label: string; icon: React.ReactNode }[] = [
      { key: 'media', label: 'Medya', icon: <Film className="w-3 h-3" /> },
      { key: 'game', label: 'Oyun', icon: <Gamepad2 className="w-3 h-3" /> },
      { key: 'book', label: 'Kitap', icon: <BookOpen className="w-3 h-3" /> },
    ];

    return tabsConfig
      .map((tab) => {
        const tabAnkiItems = ankiItems.filter((it) => it.mainTab === tab.key);
        if (tabAnkiItems.length === 0) return null;

        const catMap = new Map<string, { id: string; name: string; count: number; subs: Set<string> }>();
        const rawCats = categories[tab.key] || [];

        tabAnkiItems.forEach((it) => {
          const foundCat = rawCats.find((c) => c.id === it.cat);
          const catId = foundCat ? foundCat.id : it.cat;
          const catName = foundCat ? foundCat.name : it.cat;

          if (!catMap.has(catId)) {
            catMap.set(catId, { id: catId, name: catName, count: 0, subs: new Set<string>() });
          }
          const entry = catMap.get(catId)!;
          entry.count++;
          if (it.sub && it.sub.trim()) {
            entry.subs.add(it.sub);
          }
        });

        const activeCats = Array.from(catMap.values())
          .map((entry) => ({
            id: entry.id,
            name: entry.name,
            count: entry.count,
            subs: Array.from(entry.subs).sort((a, b) => a.localeCompare(b, 'tr')),
          }))
          .sort((a, b) => a.name.localeCompare(b.name, 'tr'));

        return {
          key: tab.key,
          label: tab.label,
          icon: tab.icon,
          totalCount: tabAnkiItems.length,
          categories: activeCats,
        };
      })
      .filter(Boolean) as {
        key: 'media' | 'game' | 'book';
        label: string;
        icon: React.ReactNode;
        totalCount: number;
        categories: { id: string; name: string; count: number; subs: string[] }[];
      }[];
  }, [ankiItems, categories]);

  // Desktop Hover Handlers (Snappy 120ms timeout as in HeaderTabs.tsx)
  const handleMouseEnterTab = (tab: 'media' | 'game' | 'book') => {
    // Only trigger hover on non-touch devices (matchMedia pointer: fine)
    if (window.matchMedia('(pointer: fine)').matches) {
      if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
      setOpenDropdown(tab);
    }
  };

  const handleMouseLeaveTab = () => {
    if (window.matchMedia('(pointer: fine)').matches) {
      if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
      hoverTimeoutRef.current = setTimeout(() => {
        setOpenDropdown(null);
      }, 120);
    }
  };

  // Tab Click Handler (Desktop vs Mobile dual-step logic)
  const handleTabButtonClick = (tab: 'media' | 'game' | 'book') => {
    const isTouchDevice = !window.matchMedia('(pointer: fine)').matches;

    if (isTouchDevice) {
      // Mobile / Touch behavior (HeaderTabs.tsx lines 520-580 pattern):
      // Step 1: If coming from another tab, immediately select this tab and DO NOT open dropdown.
      if (activeFilter.tab !== tab) {
        setActiveFilter({ tab });
        setOpenDropdown(null);
      } else {
        // Step 2: If already on this tab and clicked again, toggle the dropdown menu!
        setOpenDropdown((prev) => (prev === tab ? null : tab));
      }
    } else {
      // Desktop behavior:
      // Clicking the tab button directly selects all of this tab and closes dropdown
      setActiveFilter({ tab });
      setOpenDropdown(null);
    }
  };

  // Filter items based on active category & search query
  const filteredItems = useMemo(() => {
    let result = ankiItems;

    // Category / Tab filtering
    if (activeFilter.tab !== 'all') {
      result = result.filter((item) => item.mainTab === activeFilter.tab);
      if (activeFilter.catId) {
        result = result.filter((item) => item.cat === activeFilter.catId);
      }
      if (activeFilter.sub) {
        result = result.filter((item) => item.sub === activeFilter.sub);
      }
    }

    // Search query filtering
    if (searchQuery.trim()) {
      const q = toSearchText(searchQuery).trim();
      result = result.filter((item) => {
        const titleMatch = toSearchText(item.title).includes(q);
        const tagMatch = item.ankiFrontTags?.some((t) => toSearchText(t).includes(q));
        const badgeMatch = getAnkiFrontBadges(item).some((b) => toSearchText(b.text).includes(q));
        const catList = categories[item.mainTab] || [];
        const cat = catList.find((c) => c.id === item.cat);
        const catMatch = cat ? toSearchText(cat.name).includes(q) : false;
        const subMatch = item.sub ? toSearchText(item.sub).includes(q) : false;
        return titleMatch || tagMatch || badgeMatch || catMatch || subMatch;
      });
    }

    // A to Z alphabetical sorting (Turkish locale)
    return [...result].sort((a, b) =>
      a.title.localeCompare(b.title, 'tr', { sensitivity: 'base' })
    );
  }, [ankiItems, activeFilter, searchQuery, categories]);

  // Auto-select first item when list changes or on open
  useEffect(() => {
    if (filteredItems.length === 0) {
      setSelectedItemId(null);
      return;
    }
    // If selected item is not in filtered list, select first
    if (!selectedItemId || !filteredItems.some((item) => item.id === selectedItemId)) {
      setSelectedItemId(filteredItems[0].id);
    }
  }, [filteredItems, selectedItemId]);

  // Currently selected item
  const selectedItem = useMemo(() => {
    if (!selectedItemId) return filteredItems[0] || null;
    return filteredItems.find((i) => i.id === selectedItemId) || filteredItems[0] || null;
  }, [filteredItems, selectedItemId]);

  // Reset active image index to 0 when selected card changes
  useEffect(() => {
    setActiveImageIndex(0);
  }, [selectedItemId]);

  // Multi-image list for selected item (Main poster + extra scene images)
  const galleryImages = useMemo(() => {
    if (!selectedItem) return [];
    const list: { url: string; blurs: AnkiBlurBox[]; isExtra?: boolean }[] = [];
    if (selectedItem.thumbnail) {
      list.push({
        url: selectedItem.thumbnail,
        blurs: selectedItem.ankiMainBlurs || [],
        isExtra: false,
      });
    }
    if (selectedItem.ankiExtraImages && selectedItem.ankiExtraImages.length > 0) {
      selectedItem.ankiExtraImages.forEach((extra) => {
        if (extra.url) {
          list.push({
            url: extra.url,
            blurs: extra.blurs || [],
            isExtra: true,
          });
        }
      });
    }
    return list;
  }, [selectedItem]);

  const safeImageIndex = Math.min(activeImageIndex, Math.max(0, galleryImages.length - 1));
  const activeImage = galleryImages[safeImageIndex];

  // Touch swipe support for multi-image cards on mobile
  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (galleryImages.length <= 1) return;
    touchStartXRef.current = e.touches[0].clientX;
    touchStartYRef.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null) return;
    const touchEndX = e.changedTouches[0].clientX;
    const touchEndY = e.changedTouches[0].clientY;
    const diffX = touchEndX - touchStartXRef.current;
    const diffY = touchEndY - (touchStartYRef.current ?? 0);
    touchStartXRef.current = null;
    touchStartYRef.current = null;

    if (Math.abs(diffX) > 35 && Math.abs(diffX) > Math.abs(diffY)) {
      if (diffX < 0) {
        // Sola kaydırma (Swipe Left) -> Sonraki görsel
        setActiveImageIndex((prev) => Math.min(galleryImages.length - 1, prev + 1));
      } else {
        // Sağa kaydırma (Swipe Right) -> Önceki görsel
        setActiveImageIndex((prev) => Math.max(0, prev - 1));
      }
    }
  };

  // Front badges (User custom tags or Otomatik Akıl)
  const frontBadges = useMemo(() => {
    if (!selectedItem) return [];
    return getAnkiFrontBadges(selectedItem);
  }, [selectedItem]);

  // Helper to get category text
  const getCategoryPath = useCallback(
    (item: ArchiveItem): string => {
      const tabName =
        item.mainTab === 'media' ? 'Medya' : item.mainTab === 'game' ? 'Oyun' : 'Kitap';
      const catList = categories[item.mainTab] || [];
      const cat = catList.find((c) => c.id === item.cat);
      const catName = cat ? cat.name : item.cat;
      if (item.sub) {
        return `${tabName} > ${catName} > ${item.sub}`;
      }
      return `${tabName} > ${catName}`;
    },
    [categories]
  );

  const getCategoryShortLabel = useCallback(
    (item: ArchiveItem): string => {
      const catList = categories[item.mainTab] || [];
      const cat = catList.find((c) => c.id === item.cat);
      return cat ? cat.name : item.cat;
    },
    [categories]
  );

  // Stable ref for keyboard handler
  const stateRef = useRef({
    filteredItems,
    selectedItemId,
    safeImageIndex,
    galleryImagesLength: galleryImages.length,
    isModalActive: !isEditorOpen && !isDetailOpen && !dialogOptions,
  });
  useEffect(() => {
    stateRef.current = {
      filteredItems,
      selectedItemId,
      safeImageIndex,
      galleryImagesLength: galleryImages.length,
      isModalActive: !isEditorOpen && !isDetailOpen && !dialogOptions,
    };
  });

  // Keyboard navigation: Arrow Up, Arrow Down, Arrow Left, Arrow Right, Space
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const { isModalActive } = stateRef.current;
      if (!isModalActive) return;

      const activeEl = document.activeElement;
      const isInputFocused =
        activeEl instanceof HTMLInputElement || activeEl instanceof HTMLTextAreaElement;

      // Space toggles blur preview (ONLY when not typing in search/input)
      if (e.code === 'Space' && !isInputFocused) {
        e.preventDefault();
        setIsBlurHidden((prev) => !prev);
        return;
      }

      // Arrow Down from search input: focus down to first item in the list
      if (e.key === 'ArrowDown' && activeEl === searchInputRef.current) {
        e.preventDefault();
        const { filteredItems: currentItems } = stateRef.current;
        if (currentItems.length > 0) {
          searchInputRef.current?.blur();
          setSelectedItemId(currentItems[0].id);
          setActiveImageIndex(0);
        }
        return;
      }

      // Arrow Left / Arrow Right: Switch between multi-images of the selected card
      if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !isInputFocused) {
        const { galleryImagesLength, safeImageIndex: curIdx } = stateRef.current;
        if (galleryImagesLength > 1) {
          e.preventDefault();
          if (e.key === 'ArrowLeft') {
            setActiveImageIndex(Math.max(0, curIdx - 1));
          } else {
            setActiveImageIndex(Math.min(galleryImagesLength - 1, curIdx + 1));
          }
          return;
        }
      }

      // Arrow navigation inside list (Arrow Up / Arrow Down)
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !isInputFocused) {
        e.preventDefault();
        const { filteredItems: currentItems, selectedItemId: currentId } = stateRef.current;
        if (currentItems.length === 0) return;

        const currentIndex = currentItems.findIndex((i) => i.id === currentId);
        if (currentIndex === -1) {
          setSelectedItemId(currentItems[0].id);
          setActiveImageIndex(0);
          return;
        }

        let nextIndex = currentIndex;
        if (e.key === 'ArrowDown') {
          nextIndex = Math.min(currentIndex + 1, currentItems.length - 1);
        } else if (e.key === 'ArrowUp') {
          nextIndex = Math.max(currentIndex - 1, 0);
        }

        if (nextIndex !== currentIndex) {
          setSelectedItemId(currentItems[nextIndex].id);
          setActiveImageIndex(0);
          const el = document.getElementById(`anki-card-item-${currentItems[nextIndex].id}`);
          el?.scrollIntoView({ block: 'nearest' });
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const handleSelectCard = useCallback((id: string) => {
    setSelectedItemId(id);
    setActiveImageIndex(0);
    setMobileView('detail');
  }, []);

  // Action: Reset card progress (Kartı Sıfırla)
  const handlePromptResetCard = () => {
    if (!selectedItem) return;
    setDialogOptions({
      type: 'confirm',
      title: 'Kartı Sıfırla',
      message: `"${selectedItem.title}" kartının çalışma ve tekrar geçmişi sıfırlanacaktır. Görsel ve blur ayarları korunur. Devam etmek istiyor musunuz?`,
      confirmText: 'Kartı Sıfırla',
      cancelText: 'Vazgeç',
      onConfirm: () => {
        const virtualNow = new Date(Date.now() + virtualTimeOffsetMs);
        const newCard = initAnkiCard(virtualNow);
        if (onUpdateItem) {
          onUpdateItem({
            ...selectedItem,
            ankiCard: newCard,
          });
        }
      },
    });
  };

  // Action: Remove card from Anki deck (Anki'den Çıkar)
  const handlePromptRemoveFromAnki = () => {
    if (!selectedItem) return;
    setDialogOptions({
      type: 'confirm',
      title: "Anki'den Çıkar",
      message: `"${selectedItem.title}" Anki destesinden çıkarılacaktır. Eser arşivinizde kalmaya devam eder. Emin misiniz?`,
      confirmText: 'Desteden Çıkar',
      cancelText: 'Vazgeç',
      isDestructive: true,
      onConfirm: () => {
        const currentIndex = filteredItems.findIndex((i) => i.id === selectedItem.id);
        let nextSelectedId: string | null = null;
        if (filteredItems.length > 1) {
          if (currentIndex < filteredItems.length - 1) {
            nextSelectedId = filteredItems[currentIndex + 1].id;
          } else {
            nextSelectedId = filteredItems[currentIndex - 1].id;
          }
        }
        setSelectedItemId(nextSelectedId);

        if (onUpdateItem) {
          onUpdateItem({
            ...selectedItem,
            anki: false,
          });
        }
      },
    });
  };

  if (!isOpen) return null;

  // Phone, card open: the header only has back, title, image switcher and close; the list tools are hidden
  const isMobileDetail = mobileView === 'detail';

  const galleryNav =
    galleryImages.length > 1 ? (
      <div className="flex items-center gap-0.5 px-1 md:px-1.5 py-0.5 rounded-lg bg-white/10 md:bg-black/60 border border-white/15 text-slate-200 shadow-sm md:backdrop-blur-md">
        <button
          type="button"
          disabled={safeImageIndex <= 0}
          onClick={() => setActiveImageIndex((prev) => Math.max(0, prev - 1))}
          className="p-1 rounded hover:bg-white/15 disabled:opacity-25 disabled:pointer-events-none transition-colors cursor-pointer text-slate-300 hover:text-white"
          title="Önceki Görsel (Sol Ok tuşu)"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>

        <span className="font-mono text-xs px-1 md:px-1.5 text-slate-200 font-semibold select-none">
          {safeImageIndex + 1} / {galleryImages.length}
        </span>

        <button
          type="button"
          disabled={safeImageIndex >= galleryImages.length - 1}
          onClick={() =>
            setActiveImageIndex((prev) =>
              Math.min(galleryImages.length - 1, prev + 1)
            )
          }
          className="p-1 rounded hover:bg-white/15 disabled:opacity-25 disabled:pointer-events-none transition-colors cursor-pointer text-slate-300 hover:text-white"
          title="Sonraki Görsel (Sağ Ok tuşu)"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    ) : null;

  return (
    <>
      <div
        id="anki-cards-modal-backdrop"
        className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 animate-in fade-in duration-150"
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
      >
        <div
          id="anki-cards-modal-window"
          className="w-full max-w-5xl h-[88vh] sm:h-[720px] max-h-[92vh] bg-[#14161f] border border-white/15 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-slate-100 animate-in zoom-in-95 duration-150"
          onClick={(e) => e.stopPropagation()}
        >
          {/* ============================================================== */}
          {/* TOP HEADER TOOLBAR                                             */}
          {/* ============================================================== */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 px-3 sm:px-5 py-3 border-b border-white/10 bg-white/[0.02]">
            {/* Left: Title & Count */}
            <div className="flex items-center gap-2 shrink-0">
              {isMobileDetail && (
                <button
                  type="button"
                  onClick={() => setMobileView('list')}
                  title="Kartlara Dön"
                  className="md:hidden w-8 h-8 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
              )}
              <div className={`${isMobileDetail ? 'hidden md:flex' : 'flex'} w-8 h-8 rounded-xl bg-indigo-500/15 border border-indigo-500/30 items-center justify-center text-indigo-300`}>
                <Layers className="w-4 h-4" />
              </div>
              <div className="flex items-center gap-1.5">
                <h2 className="text-base font-bold text-white tracking-wide">Kartlar</h2>
                <span className={`${isMobileDetail ? 'hidden md:inline' : ''} text-xs font-mono font-medium text-slate-400 bg-white/5 border border-white/10 px-2 py-0.5 rounded-full`}>
                  {filteredItems.length}
                  {filteredItems.length !== ankiItems.length && ` / ${ankiItems.length}`}
                </span>
              </div>
            </div>

            {/* Middle/Right: Search Box & Dynamic Category Filters (phone: title + close, search, filters on separate rows) */}
            <div className="contents sm:flex sm:flex-1 sm:items-center sm:justify-end sm:gap-2 sm:min-w-0" ref={dropdownRef}>
              {isMobileDetail && <div className="md:hidden ml-auto">{galleryNav}</div>}

              {/* Live Search Input */}
              <div className={`${isMobileDetail ? 'hidden md:block' : ''} relative order-2 w-full sm:order-none sm:w-auto sm:flex-1 sm:max-w-xs sm:min-w-[130px]`}>
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Kart veya etiket ara..."
                  className="w-full pl-8 pr-7 py-1.5 bg-black/30 border border-white/10 hover:border-white/20 focus:border-indigo-500/60 focus:bg-black/50 rounded-lg text-xs text-white placeholder-slate-500 outline-none transition-all"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    title="Aramayı Temizle"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Category Filter Menus (Available on both desktop & mobile) */}
              <div className={`${isMobileDetail ? 'hidden md:flex' : 'flex'} relative order-3 w-full sm:static sm:order-none sm:w-auto items-center gap-1 text-xs`}>
                {/* [ Tümü ] */}
                <button
                  type="button"
                  onClick={() => {
                    setActiveFilter({ tab: 'all' });
                    setOpenDropdown(null);
                  }}
                  className={`flex-1 sm:flex-none px-2.5 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                    activeFilter.tab === 'all'
                      ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-500/20'
                      : 'bg-white/5 hover:bg-white/10 text-slate-300'
                  }`}
                >
                  Tümü
                </button>

                {/* Dynamic Tab Dropdowns (Medya, Oyun, Kitap) */}
                {dynamicCategoryTabs.map((tab) => (
                  <div
                    key={tab.key}
                    className="flex-1 sm:flex-none sm:relative"
                    onMouseEnter={() => handleMouseEnterTab(tab.key)}
                    onMouseLeave={handleMouseLeaveTab}
                  >
                    <button
                      type="button"
                      onClick={() => handleTabButtonClick(tab.key)}
                      className={`w-full sm:w-auto justify-center px-2.5 py-1.5 rounded-lg font-medium transition-colors flex items-center gap-1 cursor-pointer ${
                        activeFilter.tab === tab.key
                          ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-500/20'
                          : 'bg-white/5 hover:bg-white/10 text-slate-300'
                      }`}
                    >
                      {tab.icon}
                      <span>{tab.label}</span>
                      <ChevronDown
                        className={`w-3 h-3 text-slate-400 transition-transform duration-150 ${
                          openDropdown === tab.key ? 'rotate-180 text-white' : ''
                        }`}
                      />
                    </button>

                    {/* Dropdown Menu (No artificial "Tüm Medya" header button; direct categories & subgroups) */}
                    {openDropdown === tab.key && (
                      <div
                        className="absolute left-0 right-0 sm:left-auto top-full mt-1.5 sm:w-64 bg-[#181a24] border border-white/15 rounded-xl shadow-2xl z-50 p-2 text-xs max-h-72 overflow-y-auto custom-scrollbar animate-in fade-in zoom-in-95 duration-100 space-y-1.5"
                        onMouseEnter={() => {
                          if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
                        }}
                      >
                        {tab.categories.map((cat) => {
                          const isCatActive =
                            activeFilter.tab === tab.key && activeFilter.catId === cat.id;

                          return (
                            <div
                              key={cat.id}
                              className={`p-1.5 rounded-lg border transition-all ${
                                isCatActive
                                  ? 'bg-white/10 border-indigo-500/40'
                                  : 'bg-white/[0.03] border-white/5 hover:bg-white/[0.06]'
                              }`}
                            >
                              {/* Category Main Row */}
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveFilter({ tab: tab.key, catId: cat.id });
                                  setOpenDropdown(null);
                                }}
                                className="w-full flex items-center justify-between px-2 py-1 text-xs font-semibold text-slate-200 hover:text-white transition-colors text-left cursor-pointer"
                              >
                                <span className="truncate pr-2">{cat.name}</span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <span className="text-[10px] text-slate-500 font-mono">
                                    ({cat.count})
                                  </span>
                                  {isCatActive && !activeFilter.sub && (
                                    <Check className="w-3.5 h-3.5 text-indigo-400" />
                                  )}
                                </div>
                              </button>

                              {/* Category Subgroups Pills (If Any) */}
                              {cat.subs && cat.subs.length > 0 && (
                                <div className="flex items-center gap-1 flex-wrap pt-1 mt-1 border-t border-white/5 px-1">
                                  {cat.subs.map((sub) => {
                                    const isSubActive = isCatActive && activeFilter.sub === sub;
                                    return (
                                      <button
                                        key={sub}
                                        type="button"
                                        onClick={() => {
                                          setActiveFilter({ tab: tab.key, catId: cat.id, sub });
                                          setOpenDropdown(null);
                                        }}
                                        className={`px-2 py-0.5 rounded-md text-[10px] font-medium transition-all cursor-pointer ${
                                          isSubActive
                                            ? 'bg-indigo-600 text-white shadow'
                                            : 'bg-neutral-800/80 text-slate-300 hover:text-white border border-white/10 hover:border-white/20'
                                        }`}
                                      >
                                        {sub}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Close Modal Button */}
              <button
                type="button"
                onClick={onClose}
                title="Kapat"
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer shrink-0 ml-0.5"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* ============================================================== */}
          {/* MAIN MASTER-DETAIL CONTENT                                     */}
          {/* ============================================================== */}
          <div className="flex-1 flex overflow-hidden">
            {/* ------------------------------------------------------------ */}
            {/* LEFT COLUMN: A-Z Cards List (Memoized rows)                  */}
            {/* ------------------------------------------------------------ */}
            <div
              ref={listContainerRef}
              className={`${
                mobileView === 'detail' ? 'hidden md:flex' : 'flex'
              } w-full md:w-5/12 lg:w-4/12 border-r border-white/10 overflow-y-auto custom-scrollbar flex-col bg-black/10`}
            >
              {filteredItems.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-slate-500">
                  <Layers className="w-10 h-10 mb-2 opacity-30" />
                  <p className="text-xs font-medium text-slate-400">
                    {ankiItems.length === 0
                      ? 'Henüz Anki destesinde kart bulunmuyor.'
                      : 'Filtreye uygun kart bulunamadı.'}
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-white/5 font-sans">
                  {filteredItems.map((item) => (
                    <CardRow
                      key={item.id}
                      item={item}
                      isSelected={selectedItem?.id === item.id}
                      categoryLabel={getCategoryShortLabel(item)}
                      onSelect={handleSelectCard}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* ------------------------------------------------------------ */}
            {/* RIGHT COLUMN: Selected Card Live Preview & Actions           */}
            {/* ------------------------------------------------------------ */}
            <div
              className={`${
                mobileView === 'list' ? 'hidden md:flex' : 'flex'
              } flex-1 flex-col overflow-y-auto custom-scrollbar p-3 md:p-6 bg-gradient-to-b from-transparent to-black/20`}
            >
              {selectedItem ? (
                <div className="flex-1 min-h-0 md:flex-none md:min-h-[auto] flex flex-col items-center [justify-content:safe_center] max-w-md mx-auto w-full md:my-auto space-y-3 md:space-y-4">
                  {/* Zero-Shift Reserved Gallery Navigation Header (h-8 / min-h-[32px] ensures poster never shifts) */}
                  <div className="hidden md:flex h-8 min-h-[32px] items-center justify-center w-full select-none">
                    {galleryNav}
                  </div>

                  {/* Visual Poster & Live Blur Boxes (Mobilde çoklu görsel varsa parmakla sağa/sola kaydırarak geçiş yapılabilir) */}
                  {/* Phone: the poster fills the width and shrinks (keeping 2:3, blurs are in %) until the text below fits */}
                  <div className="w-full aspect-[2/3] min-h-[220px] [container-type:size] md:w-auto md:aspect-auto md:min-h-0 md:[container-type:normal] flex items-center justify-center">
                    <div
                      onTouchStart={handleTouchStart}
                      onTouchEnd={handleTouchEnd}
                      className="relative w-[min(100cqw,66.667cqh)] md:w-64 aspect-[2/3] md:max-h-[380px] rounded-xl overflow-hidden border border-white/15 bg-black/40 shadow-2xl group select-none"
                    >
                      {activeImage?.url ? (
                        <img
                          key={`${selectedItem.id}-${safeImageIndex}`}
                          src={activeImage.url}
                          alt={selectedItem.title}
                          loading="eager"
                          decoding="async"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center text-slate-500">
                          <ImageIcon className="w-12 h-12 mb-2 opacity-40" />
                          <span className="text-xs">Poster Görseli Yok</span>
                        </div>
                      )}

                      {/* Render Live Blur Boxes for Active Image (GPU accelerated) */}
                      {!isBlurHidden &&
                        activeImage?.blurs &&
                        activeImage.blurs.map((box: AnkiBlurBox) => (
                          <div
                            key={box.id}
                            className="absolute bg-black/60 backdrop-blur-md border border-white/20 rounded shadow-md pointer-events-none transition-opacity duration-150"
                            style={{
                              left: `${box.x}%`,
                              top: `${box.y}%`,
                              width: `${box.width}%`,
                              height: `${box.height}%`,
                              transform: 'translateZ(0)',
                              willChange: 'transform',
                            }}
                          />
                        ))}

                      {/* Toggle Blur Preview Button - Compact 28x28 icon tightly pinned to top-right */}
                      <button
                        type="button"
                        onClick={() => setIsBlurHidden((prev) => !prev)}
                        title={
                          isBlurHidden
                            ? "Blur'ları Göster (Space)"
                            : "Blur'ları Kaldır / Önizle (Space)"
                        }
                        aria-label="Blur Aç / Kapat"
                        className="absolute top-1.5 right-1.5 w-7 h-7 rounded-md bg-black/70 hover:bg-black/90 active:scale-95 backdrop-blur-md border border-white/20 text-white flex items-center justify-center shadow-lg transition-all cursor-pointer opacity-90 hover:opacity-100"
                      >
                        {isBlurHidden ? (
                          <EyeOff className="w-3.5 h-3.5 text-amber-300" />
                        ) : (
                          <Eye className="w-3.5 h-3.5 text-indigo-300" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Card Info Details */}
                  <div className="w-full shrink-0 text-center space-y-1.5">
                    <h3 className="text-base sm:text-lg font-bold text-white tracking-wide">
                      {selectedItem.title}
                    </h3>
                    <p className="text-xs text-slate-400 font-medium">
                      {getCategoryPath(selectedItem)}
                    </p>

                    {/* Front Badges (Kullanıcı Seçimi veya Otomatik Akıl) */}
                    {frontBadges.length > 0 && (
                      <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                        {frontBadges.map((badge, idx) => {
                          let iconNode = (
                            <Building2 className="w-2.5 h-2.5 text-indigo-400 shrink-0" />
                          );
                          let roleLabel = 'Firma / Stüdyo';

                          if (badge.role === 'author') {
                            iconNode = (
                              <PenTool className="w-2.5 h-2.5 text-amber-400 shrink-0" />
                            );
                            roleLabel = 'Yazar';
                          } else if (badge.role === 'translator') {
                            iconNode = (
                              <Globe className="w-2.5 h-2.5 text-sky-400 shrink-0" />
                            );
                            roleLabel = 'Çevirmen';
                          } else if (badge.role === 'publisher') {
                            iconNode = (
                              <BookOpen className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
                            );
                            roleLabel = 'Yayınevi';
                          } else if (badge.role === 'director') {
                            iconNode = (
                              <Clapperboard className="w-2.5 h-2.5 text-amber-400 shrink-0" />
                            );
                            roleLabel = 'Yönetmen';
                          } else if (badge.role === 'actors') {
                            iconNode = (
                              <Users className="w-2.5 h-2.5 text-sky-400 shrink-0" />
                            );
                            roleLabel = 'Oyuncular / Seslendirme';
                          } else if (badge.role === 'developer') {
                            iconNode = (
                              <Gamepad2 className="w-2.5 h-2.5 text-indigo-400 shrink-0" />
                            );
                            roleLabel = 'Geliştirici / Stüdyo';
                          }

                          return (
                            <span
                              key={idx}
                              title={roleLabel}
                              className="px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-slate-300 text-[10px] font-medium flex items-center gap-1 shadow-sm"
                            >
                              {iconNode}
                              <span>{badge.text}</span>
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* 4 Functional Action Buttons (hidden on phones: read-only there) */}
                  <div className="w-full pt-1 sm:pt-2 hidden md:grid grid-cols-2 gap-2 text-xs">
                    {/* [ ✏️ Anki Editörü Aç ] */}
                    <button
                      type="button"
                      onClick={() => setIsEditorOpen(true)}
                      className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-slate-200 font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer hover:border-indigo-500/40"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-indigo-400" />
                      <span>Anki Editörü Aç</span>
                    </button>

                    {/* [ 👁️ Kartı Düzenle ] */}
                    <button
                      type="button"
                      onClick={() => setIsDetailOpen(true)}
                      className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-slate-200 font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer hover:border-emerald-500/40"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Kartı Düzenle</span>
                    </button>

                    {/* [ 🔄 Kartı Sıfırla ] */}
                    <button
                      type="button"
                      onClick={handlePromptResetCard}
                      className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-slate-200 font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer hover:border-amber-500/40"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
                      <span>Kartı Sıfırla</span>
                    </button>

                    {/* [ 🗑️ Anki'den Çıkar ] */}
                    <button
                      type="button"
                      onClick={handlePromptRemoveFromAnki}
                      className="px-3 py-2 rounded-xl bg-white/10 hover:bg-rose-500/20 border border-white/10 text-slate-200 hover:text-rose-200 font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer hover:border-rose-500/40"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                      <span>Anki&apos;den Çıkar</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-center text-slate-500 space-y-2">
                  <Layers className="w-12 h-12 opacity-30" />
                  <p className="text-sm font-medium text-slate-400">Kart Seçilmedi</p>
                  <p className="text-xs text-slate-500 max-w-xs">
                    Önizlemesini görmek için sol listeden bir karta tıklayın veya yön tuşlarını kullanın.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Anki Editor Modal (Direct Blur & Scene Editor) */}
      {isEditorOpen && selectedItem && (
        <AnkiEditorModal
          isOpen={isEditorOpen}
          itemTitle={selectedItem.title}
          initialThumbnail={selectedItem.thumbnail}
          initialMainBlurs={selectedItem.ankiMainBlurs}
          initialExtraImages={selectedItem.ankiExtraImages}
          onApply={(data) => {
            if (onUpdateItem && selectedItem) {
              onUpdateItem({
                ...selectedItem,
                thumbnail: data.thumbnail,
                ankiMainBlurs: data.mainBlurs,
                ankiExtraImages: data.extraImages,
              });
            }
            setIsEditorOpen(false);
          }}
          onClose={() => setIsEditorOpen(false)}
        />
      )}

      {/* Item Detail Modal (Full Archive Card Inspection & Edit) */}
      {isDetailOpen && selectedItem && (
        <ItemDetailModal
          item={selectedItem}
          categories={categories[selectedItem.mainTab] || []}
          allItems={items}
          customBadges={customBadges}
          onSave={(updated) => {
            if (onSaveItemDetail) onSaveItemDetail(updated);
            else if (onUpdateItem) onUpdateItem(updated);
            setIsDetailOpen(false);
          }}
          onDelete={(id) => {
            if (onDeleteItem) onDeleteItem(id);
            setIsDetailOpen(false);
          }}
          onClose={() => setIsDetailOpen(false)}
        />
      )}

      {/* Confirmation Dialog (Reset / Remove) */}
      <CustomDialog options={dialogOptions} onClose={() => setDialogOptions(null)} />
    </>
  );
};
