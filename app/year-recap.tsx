import { useMemo, useRef, useState } from 'react';
import {
  Alert,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';
import { Colors } from '@/constants/colors';
import { resolveCoverUri } from '@/lib/covers';
import { computeYearRecap, recapYears } from '@/lib/recap';
import { useBookStore } from '@/store/bookStore';
import { useGoalStore } from '@/store/goalStore';

// 표지 모음에 보여줄 최대 권수 (넘으면 "+N"으로 줄인다)
const COVER_LIMIT = 18;

export default function YearRecapScreen() {
  const { year: yearParam } = useLocalSearchParams<{ year?: string }>();
  const { books } = useBookStore();
  const currentYear = new Date().getFullYear();
  const years = useMemo(() => recapYears(books, currentYear), [books, currentYear]);
  const [year, setYear] = useState(() => {
    const y = Number(yearParam);
    return Number.isInteger(y) && y > 0 ? y : currentYear;
  });
  const target = useGoalStore((s) => s.goals[year]);
  const recap = useMemo(() => computeYearRecap(books, year), [books, year]);
  const cardRef = useRef<View>(null);
  const [sharing, setSharing] = useState(false);

  // years는 최신순이라 "이전 해"가 배열에서는 뒤쪽이다.
  const idx = years.indexOf(year);
  const olderYear = idx >= 0 ? years[idx + 1] : years.find((y) => y < year);
  const newerYear = idx > 0 ? years[idx - 1] : undefined;

  const onShare = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      const uri = await captureRef(cardRef, { format: 'png', quality: 1 });
      if (!(await Sharing.isAvailableAsync())) {
        Alert.alert('이 기기에서는 공유할 수 없어요');
        return;
      }
      await Sharing.shareAsync(uri, {
        mimeType: 'image/png',
        UTI: 'public.png',
        dialogTitle: `${year}년 독서 결산`,
      });
    } catch (e: any) {
      Alert.alert('공유 실패', e?.message ?? String(e));
    } finally {
      setSharing(false);
    }
  };

  const monthlyMax = Math.max(1, ...recap.monthly);
  const covers = recap.books.slice(0, COVER_LIMIT);
  const moreCovers = recap.books.length - covers.length;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.yearNav}>
        <YearArrow
          label="‹"
          disabled={olderYear === undefined}
          onPress={() => olderYear !== undefined && setYear(olderYear)}
        />
        <Text style={styles.yearText}>{year}년</Text>
        <YearArrow
          label="›"
          disabled={newerYear === undefined}
          onPress={() => newerYear !== undefined && setYear(newerYear)}
        />
      </View>

      {/* 이 View가 그대로 이미지로 저장된다. collapsable을 꺼야 안드로이드에서 캡처된다. */}
      <View ref={cardRef} collapsable={false} style={styles.card}>
        <Text style={styles.cardBrand}>책력</Text>
        <Text style={styles.cardTitle}>{year}년 독서 결산</Text>

        {recap.finished === 0 ? (
          <Text style={styles.empty}>이 해에 완독한 책이 없어요</Text>
        ) : (
          <>
            <View style={styles.hero}>
              <Text style={styles.heroNum}>{recap.finished}</Text>
              <Text style={styles.heroUnit}>권 완독</Text>
            </View>
            {!!target && (
              <Text style={styles.goalLine}>
                목표 {target}권 중 {Math.round((recap.finished / target) * 100)}%
                {recap.finished >= target ? ' · 달성!' : ''}
              </Text>
            )}

            <View style={styles.statGrid}>
              <Stat
                label="평균 평점"
                value={
                  recap.avgRating !== null
                    ? `★ ${recap.avgRating.toFixed(1)}`
                    : '—'
                }
              />
              <Stat
                label="평균 독서 기간"
                value={recap.avgDays !== null ? `${recap.avgDays}일` : '—'}
              />
              <Stat label="독후감" value={`${recap.reportCount}편`} />
              <Stat
                label="가장 많이 읽은 달"
                value={
                  recap.bestMonth
                    ? `${recap.bestMonth.month}월 · ${recap.bestMonth.count}권`
                    : '—'
                }
              />
              <Stat
                label="가장 많이 읽은 장르"
                value={
                  recap.topGenre
                    ? `${recap.topGenre.name} · ${recap.topGenre.count}권`
                    : '—'
                }
              />
              <Stat label="다시 읽은 책" value={`${recap.rereadCount}권`} />
            </View>

            <Text style={styles.blockTitle}>월별 완독</Text>
            <View style={styles.barChart}>
              {recap.monthly.map((count, i) => (
                <View key={i} style={styles.barCol}>
                  <View style={styles.barValWrap}>
                    {count > 0 && <Text style={styles.barVal}>{count}</Text>}
                  </View>
                  <View style={styles.barTrack}>
                    <View
                      style={[
                        styles.bar,
                        {
                          height: `${(count / monthlyMax) * 100}%`,
                          backgroundColor:
                            count > 0 ? Colors.primary : Colors.border,
                        },
                        count === 0 && { height: 2 },
                      ]}
                    />
                  </View>
                  <Text style={styles.barLabel}>{i + 1}</Text>
                </View>
              ))}
            </View>

            {recap.topBooks.length > 0 && (
              <>
                <Text style={styles.blockTitle}>올해의 책</Text>
                <View style={{ gap: 8 }}>
                  {recap.topBooks.map((b, i) => (
                    <View key={b.id} style={styles.topRow}>
                      <Text style={styles.topRank}>{i + 1}</Text>
                      {b.cover_local_path ? (
                        <Image
                          source={{ uri: resolveCoverUri(b.cover_local_path)! }}
                          style={styles.topCover}
                        />
                      ) : (
                        <View style={[styles.topCover, styles.coverEmpty]} />
                      )}
                      <View style={{ flex: 1 }}>
                        <Text style={styles.topTitle} numberOfLines={1}>
                          {b.title}
                        </Text>
                        {!!b.author && (
                          <Text style={styles.topSub} numberOfLines={1}>
                            {b.author}
                          </Text>
                        )}
                      </View>
                      <Text style={styles.topRating}>
                        ★ {b.rating!.toFixed(1)}
                      </Text>
                    </View>
                  ))}
                </View>
              </>
            )}

            <Text style={styles.blockTitle}>읽은 책</Text>
            <View style={styles.coverGrid}>
              {covers.map((b) =>
                b.cover_local_path ? (
                  <Image
                    key={b.id}
                    source={{ uri: resolveCoverUri(b.cover_local_path)! }}
                    style={styles.gridCover}
                  />
                ) : (
                  <View key={b.id} style={[styles.gridCover, styles.coverEmpty]}>
                    <Text style={styles.gridCoverText} numberOfLines={3}>
                      {b.title}
                    </Text>
                  </View>
                )
              )}
              {moreCovers > 0 && (
                <View style={[styles.gridCover, styles.coverEmpty]}>
                  <Text style={styles.moreText}>+{moreCovers}</Text>
                </View>
              )}
            </View>
          </>
        )}
      </View>

      {recap.finished > 0 && Platform.OS !== 'web' && (
        <Pressable
          onPress={onShare}
          disabled={sharing}
          style={({ pressed }) => [
            styles.shareBtn,
            (pressed || sharing) && { opacity: 0.5 },
          ]}
        >
          <Text style={styles.shareBtnText}>
            {sharing ? '이미지 만드는 중…' : '이미지로 공유'}
          </Text>
        </Pressable>
      )}
      <View style={{ height: 32 }} />
    </ScrollView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function YearArrow({
  label,
  disabled,
  onPress,
}: {
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={12}
      style={({ pressed }) => [
        styles.yearArrow,
        (pressed || disabled) && { opacity: 0.3 },
      ]}
    >
      <Text style={styles.yearArrowText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16, gap: 14 },
  yearNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
  },
  yearText: { fontSize: 18, fontWeight: '700', color: Colors.textPrimary },
  yearArrow: { paddingHorizontal: 8, paddingVertical: 2 },
  yearArrowText: { fontSize: 24, color: Colors.primary, fontWeight: '600' },
  card: {
    padding: 20,
    borderRadius: 14,
    backgroundColor: Colors.primaryLight,
    gap: 12,
  },
  cardBrand: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primaryDark,
    letterSpacing: 1,
  },
  cardTitle: { fontSize: 22, fontWeight: '800', color: Colors.textPrimary },
  empty: { fontSize: 14, color: Colors.textSecondary, paddingVertical: 24 },
  hero: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 4 },
  heroNum: {
    fontSize: 56,
    fontWeight: '800',
    color: Colors.primaryDark,
    lineHeight: 62,
  },
  heroUnit: { fontSize: 18, fontWeight: '700', color: Colors.textPrimary },
  goalLine: { fontSize: 13, color: Colors.textSecondary, marginTop: -6 },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stat: {
    flexBasis: '48%',
    flexGrow: 1,
    backgroundColor: Colors.background,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 10,
    alignItems: 'center',
    gap: 3,
  },
  statValue: { fontSize: 16, fontWeight: '700', color: Colors.textPrimary },
  statLabel: { fontSize: 11, color: Colors.textSecondary },
  blockTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginTop: 6,
  },
  barChart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 4,
    height: 120,
    backgroundColor: Colors.background,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  barCol: { flex: 1, alignItems: 'center', height: '100%' },
  barValWrap: { height: 14, justifyContent: 'flex-end' },
  barVal: { fontSize: 10, color: Colors.textSecondary },
  barTrack: { flex: 1, width: '70%', justifyContent: 'flex-end' },
  bar: { width: '100%', borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  barLabel: { fontSize: 10, color: Colors.textSecondary, marginTop: 4 },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 10,
    backgroundColor: Colors.background,
  },
  topRank: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: Colors.primary,
    color: '#fff',
    textAlign: 'center',
    lineHeight: 22,
    fontSize: 12,
    fontWeight: '700',
    overflow: 'hidden',
  },
  topCover: {
    width: 32,
    height: 46,
    borderRadius: 3,
    backgroundColor: Colors.surface,
  },
  topTitle: { fontSize: 14, fontWeight: '600', color: Colors.textPrimary },
  topSub: { fontSize: 12, color: Colors.textSecondary },
  topRating: { fontSize: 13, color: Colors.star, fontWeight: '700' },
  coverGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  gridCover: {
    width: 46,
    height: 66,
    borderRadius: 3,
    backgroundColor: Colors.surface,
  },
  coverEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 3,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
  },
  gridCoverText: {
    fontSize: 8,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  moreText: { fontSize: 13, fontWeight: '700', color: Colors.textSecondary },
  shareBtn: {
    backgroundColor: Colors.primary,
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
  },
  shareBtnText: { color: '#fff', fontSize: 15, fontWeight: '700' },
});
