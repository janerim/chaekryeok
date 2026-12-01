import { useMemo, useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors } from '@/constants/colors';
import { resolveCoverUri } from '@/lib/covers';
import { useBookStore } from '@/store/bookStore';
import type { Book } from '@/db/database';

type Filter = 'all' | 'reading' | 'finished' | 'stopped';

// 월별로 묶지 않는 정렬에서 쓰는 단일 섹션의 키
const FLAT_KEY = 'flat';

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: '전체' },
  { key: 'reading', label: '읽는 중' },
  { key: 'finished', label: '완독' },
  { key: 'stopped', label: '중단' },
];

type Sort = 'recent' | 'oldest' | 'rating' | 'title';

const SORTS: { key: Sort; label: string }[] = [
  { key: 'recent', label: '최신순' },
  { key: 'oldest', label: '오래된순' },
  { key: 'rating', label: '평점 높은순' },
  { key: 'title', label: '제목순' },
];

type YesNo = 'all' | 'yes' | 'no';

// 정렬·필터 시트에서 고르는 조건들. 상단 탭(읽는 중/완독/중단)과 함께 적용된다.
type Options = {
  sort: Sort;
  genre: string | null;
  report: YesNo;
  owned: YesNo;
  rereadOnly: boolean;
};

const DEFAULT_OPTIONS: Options = {
  sort: 'recent',
  genre: null,
  report: 'all',
  owned: 'all',
  rereadOnly: false,
};

const matchYesNo = (cond: YesNo, value: boolean) =>
  cond === 'all' || (cond === 'yes') === value;

const bookDate = (b: Book) => b.finish_date ?? b.start_date ?? b.created_at ?? '';

export default function AllRecordsScreen() {
  const { books } = useBookStore();
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [options, setOptions] = useState<Options>(DEFAULT_OPTIONS);
  const [sheetOpen, setSheetOpen] = useState(false);

  const setOption = <K extends keyof Options>(k: K, v: Options[K]) =>
    setOptions((o) => ({ ...o, [k]: v }));

  // 기록에 실제로 쓰인 장르만 고를 수 있게 한다.
  const genreChoices = useMemo(() => {
    const set = new Set<string>();
    for (const b of books) if (b.genre) set.add(b.genre);
    // 고른 장르의 책이 모두 사라져도 선택을 풀 수 있게 남겨 둔다.
    if (options.genre) set.add(options.genre);
    return [...set].sort((a, b) => a.localeCompare(b, 'ko'));
  }, [books, options.genre]);

  const activeFilterCount =
    (options.genre ? 1 : 0) +
    (options.report !== 'all' ? 1 : 0) +
    (options.owned !== 'all' ? 1 : 0) +
    (options.rereadOnly ? 1 : 0);
  const isDefault = options.sort === 'recent' && activeFilterCount === 0;
  const sortLabel = SORTS.find((x) => x.key === options.sort)!.label;

  const { sections, totalCount } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = books.filter((b) => {
      const isStopped = b.is_stopped === 1;
      if (filter === 'reading' && (b.finish_date || !b.start_date || isStopped))
        return false;
      if (filter === 'finished' && !b.finish_date) return false;
      if (filter === 'stopped' && !isStopped) return false;
      if (options.genre && b.genre !== options.genre) return false;
      if (!matchYesNo(options.report, b.has_report === 1)) return false;
      if (!matchYesNo(options.owned, b.is_owned === 1)) return false;
      if (options.rereadOnly && b.read_count <= 1) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        (b.author ?? '').toLowerCase().includes(q) ||
        (b.publisher ?? '').toLowerCase().includes(q)
      );
    });

    // 평점순·제목순은 월별로 묶으면 순서가 깨지므로 한 덩어리로 보여준다.
    if (options.sort === 'rating' || options.sort === 'title') {
      const sorted = [...filtered].sort((a, b) =>
        options.sort === 'rating'
          ? (b.rating ?? 0) - (a.rating ?? 0) ||
            (bookDate(a) < bookDate(b) ? 1 : -1)
          : a.title.localeCompare(b.title, 'ko')
      );
      const sections =
        sorted.length > 0
          ? [{ key: FLAT_KEY, title: '', year: '', data: sorted }]
          : [];
      return { sections, totalCount: sorted.length };
    }

    const dir = options.sort === 'oldest' ? -1 : 1;
    const ordered = [...filtered].sort(
      (a, b) => (bookDate(a) < bookDate(b) ? 1 : -1) * dir
    );
    const map = new Map<string, Book[]>();
    for (const b of ordered) {
      const k = bookDate(b).slice(0, 7) || '날짜 없음'; // yyyy-MM
      if (!map.has(k)) map.set(k, []);
      map.get(k)!.push(b);
    }
    const sortedKeys = [...map.keys()].sort((a, b) => (a < b ? 1 : -1) * dir);
    const sections = sortedKeys.map((k) => {
      const [y, m] = k.split('-');
      const title = y && m ? `${y}년 ${Number(m)}월` : '날짜 없음';
      return { key: k, title, year: y, data: map.get(k)! };
    });
    return { sections, totalCount: filtered.length };
  }, [books, filter, query, options]);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="제목, 저자, 출판사 검색"
          placeholderTextColor={Colors.textSecondary}
          style={styles.search}
        />
        <View style={styles.tabs}>
          {FILTERS.map((f) => {
            const active = filter === f.key;
            return (
              <Pressable
                key={f.key}
                onPress={() => setFilter(f.key)}
                style={[styles.tab, active && styles.tabActive]}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.countRow}>
          <Text style={styles.count}>{totalCount}권</Text>
          <Pressable
            onPress={() => setSheetOpen(true)}
            hitSlop={8}
            style={({ pressed }) => [
              styles.optionBtn,
              !isDefault && styles.optionBtnActive,
              pressed && { opacity: 0.6 },
            ]}
          >
            <Text
              style={[styles.optionBtnText, !isDefault && styles.optionBtnTextActive]}
            >
              {sortLabel}
              {activeFilterCount > 0 ? ` · 필터 ${activeFilterCount}` : ' · 필터'}
            </Text>
          </Pressable>
        </View>
      </View>

      <Modal
        visible={sheetOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setSheetOpen(false)}
      >
        <View style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <Pressable
              onPress={() => setOptions(DEFAULT_OPTIONS)}
              disabled={isDefault}
              hitSlop={8}
            >
              <Text style={[styles.sheetAction, isDefault && { opacity: 0.35 }]}>
                초기화
              </Text>
            </Pressable>
            <Text style={styles.sheetTitle}>정렬 · 필터</Text>
            <Pressable onPress={() => setSheetOpen(false)} hitSlop={8}>
              <Text style={styles.sheetAction}>완료</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.sheetBody}>
            <OptionGroup
              label="정렬"
              choices={SORTS}
              value={options.sort}
              onChange={(v) => setOption('sort', v)}
            />
            <OptionGroup
              label="독후감"
              choices={[
                { key: 'all', label: '전체' },
                { key: 'no', label: '미작성' },
                { key: 'yes', label: '작성' },
              ]}
              value={options.report}
              onChange={(v) => setOption('report', v)}
            />
            <OptionGroup
              label="소장"
              choices={[
                { key: 'all', label: '전체' },
                { key: 'yes', label: '소장' },
                { key: 'no', label: '미소장' },
              ]}
              value={options.owned}
              onChange={(v) => setOption('owned', v)}
            />
            <OptionGroup
              label="재독"
              choices={[
                { key: 'all', label: '전체' },
                { key: 'reread', label: '다시 읽은 책만' },
              ]}
              value={options.rereadOnly ? 'reread' : 'all'}
              onChange={(v) => setOption('rereadOnly', v === 'reread')}
            />
            <OptionGroup
              label="장르"
              choices={[
                { key: '', label: '전체' },
                ...genreChoices.map((g) => ({ key: g, label: g })),
              ]}
              value={options.genre ?? ''}
              onChange={(v) => setOption('genre', v || null)}
            />
          </ScrollView>
        </View>
      </Modal>

      <SectionList
        sections={sections}
        keyExtractor={(b) => String(b.id)}
        renderItem={({ item }) => <Row book={item} />}
        renderSectionHeader={({ section }) => {
          if (section.key === FLAT_KEY) return null;
          const prevIdx = sections.findIndex((s) => s.key === section.key) - 1;
          const prevYear = prevIdx >= 0 ? sections[prevIdx].year : null;
          const yearChanged = !!section.year && section.year !== prevYear;
          return (
            <View style={styles.sectionHeader}>
              {yearChanged && (
                <View style={styles.yearDivider}>
                  <View style={styles.yearLine} />
                  <Text style={styles.yearText}>{section.year}</Text>
                  <View style={styles.yearLine} />
                </View>
              )}
              <View style={styles.monthRow}>
                <Text style={styles.monthTitle}>{section.title}</Text>
                <Text style={styles.monthCount}>{section.data.length}권</Text>
              </View>
            </View>
          );
        }}
        contentContainerStyle={
          sections.length === 0 ? styles.emptyWrap : styles.list
        }
        ListEmptyComponent={<Text style={styles.empty}>기록이 없어요</Text>}
        ItemSeparatorComponent={() => <View style={styles.sep} />}
        SectionSeparatorComponent={() => <View style={{ height: 8 }} />}
        stickySectionHeadersEnabled={false}
      />
    </SafeAreaView>
  );
}

function OptionGroup<T extends string>({
  label,
  choices,
  value,
  onChange,
}: {
  label: string;
  choices: readonly { key: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={styles.groupLabel}>{label}</Text>
      <View style={styles.groupChips}>
        {choices.map((c) => {
          const active = c.key === value;
          return (
            <Pressable
              key={c.key}
              onPress={() => onChange(c.key)}
              style={[styles.tab, active && styles.tabActive]}
            >
              <Text style={[styles.tabText, active && styles.tabTextActive]}>
                {c.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function Row({ book }: { book: Book }) {
  const isStopped = book.is_stopped === 1;
  const isReading = !!book.start_date && !book.finish_date && !isStopped;
  return (
    <Pressable
      style={styles.row}
      onPress={() =>
        router.push({ pathname: '/book-detail', params: { id: String(book.id) } })
      }
    >
      {book.cover_local_path ? (
        <Image source={{ uri: resolveCoverUri(book.cover_local_path)! }} style={styles.cover} />
      ) : (
        <View style={[styles.cover, styles.coverEmpty]}>
          <Text style={styles.coverEmptyText} numberOfLines={2}>
            {book.title}
          </Text>
        </View>
      )}
      <View style={styles.info}>
        <Text style={styles.title} numberOfLines={2}>
          {book.from_wishlist === 1 ? '🔖 ' : ''}
          {book.title}
        </Text>
        {!!book.author && (
          <Text style={styles.sub} numberOfLines={1}>
            {book.author}
          </Text>
        )}
        <View style={styles.statusRow}>
          {book.finish_date ? (
            <View style={[styles.statusPill, { backgroundColor: Colors.primary }]}>
              <Text style={styles.statusPillText}>완독</Text>
            </View>
          ) : isStopped ? (
            <View
              style={[
                styles.statusPill,
                { backgroundColor: Colors.textSecondary },
              ]}
            >
              <Text style={styles.statusPillText}>중단</Text>
            </View>
          ) : isReading ? (
            <View style={[styles.statusPill, { backgroundColor: Colors.accent }]}>
              <Text style={styles.statusPillText}>읽는 중</Text>
            </View>
          ) : (
            <View style={[styles.statusPill, styles.statusPillMuted]}>
              <Text style={styles.statusPillMutedText}>기록</Text>
            </View>
          )}
          <Text style={styles.date} numberOfLines={1}>
            {book.finish_date
              ? book.finish_date
              : book.start_date
                ? `${book.start_date}부터`
                : '날짜 미설정'}
          </Text>
        </View>
        <View style={styles.meta}>
          {!!book.genre && (
            <View style={styles.chip}>
              <Text style={styles.chipText}>{book.genre}</Text>
            </View>
          )}
          {!!book.rating && (
            <Text style={styles.rating}>★ {book.rating.toFixed(1)}</Text>
          )}
          {book.has_report === 1 && (
            <Text style={styles.report}>✍️ 독후감</Text>
          )}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
    gap: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  search: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: Colors.textPrimary,
    backgroundColor: Colors.surface,
  },
  tabs: { flexDirection: 'row', gap: 6 },
  tab: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  tabActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  tabText: { fontSize: 13, color: Colors.textPrimary },
  tabTextActive: { color: '#fff', fontWeight: '600' },
  count: { fontSize: 12, color: Colors.textSecondary },
  countRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  optionBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  optionBtnActive: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primaryLight,
  },
  optionBtnText: { fontSize: 12, color: Colors.textSecondary, fontWeight: '600' },
  optionBtnTextActive: { color: Colors.primaryDark },
  sheet: { flex: 1, backgroundColor: Colors.background },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  sheetTitle: { fontSize: 16, fontWeight: '700', color: Colors.textPrimary },
  sheetAction: { fontSize: 15, color: Colors.primary, fontWeight: '600' },
  sheetBody: { padding: 16, gap: 22 },
  groupLabel: { fontSize: 13, color: Colors.textSecondary, fontWeight: '600' },
  groupChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  list: { padding: 16 },
  sep: { height: 12 },
  emptyWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  empty: { fontSize: 14, color: Colors.textSecondary },
  row: {
    flexDirection: 'row',
    gap: 12,
    padding: 10,
    borderRadius: 8,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cover: {
    width: 56,
    height: 80,
    borderRadius: 4,
    backgroundColor: Colors.background,
  },
  coverEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  coverEmptyText: {
    fontSize: 9,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  info: { flex: 1, gap: 3, justifyContent: 'center' },
  title: { fontSize: 15, fontWeight: '600', color: Colors.textPrimary },
  sub: { fontSize: 13, color: Colors.textSecondary },
  date: { fontSize: 12, color: Colors.textSecondary, flex: 1 },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 10,
  },
  statusPillText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  statusPillMuted: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  statusPillMutedText: {
    color: Colors.textSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  chip: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipText: { fontSize: 11, color: Colors.textSecondary },
  rating: { fontSize: 12, color: Colors.star, fontWeight: '600' },
  report: { fontSize: 11, color: Colors.primary, fontWeight: '600' },
  sectionHeader: { backgroundColor: Colors.background, paddingTop: 4 },
  yearDivider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginVertical: 10,
  },
  yearLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: Colors.border,
  },
  yearText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
    letterSpacing: 0.5,
  },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingVertical: 6,
    marginBottom: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  monthTitle: { fontSize: 14, fontWeight: '700', color: Colors.textPrimary },
  monthCount: { fontSize: 11, color: Colors.textSecondary },
});
