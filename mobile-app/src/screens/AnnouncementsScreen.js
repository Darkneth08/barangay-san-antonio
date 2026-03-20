import React, { useMemo, useState } from 'react';
import { RefreshControl, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { FormField } from '../components/FormField';
import { PrimaryButton } from '../components/PrimaryButton';
import { ScreenHero } from '../components/ScreenHero';
import { SectionCard } from '../components/SectionCard';
import { StatusPill } from '../components/StatusPill';
import { palette } from '../theme';

const getCategoryAccent = (category) => {
  const key = String(category || '').toLowerCase();
  if (key === 'event') return palette.info;
  if (key === 'emergency' || key === 'health') return palette.danger;
  if (key === 'notice') return palette.secondary;
  return palette.accent;
};

const formatAnnouncementDate = (value) => {
  if (!value) return 'No date';
  try {
    return new Date(value).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  } catch (_) {
    return 'No date';
  }
};

function SnapshotTile({ label, value, helper, tone = 'light' }) {
  return (
    <View
      style={[
        styles.snapshotTile,
        tone === 'primary' && styles.snapshotTilePrimary,
        tone === 'accent' && styles.snapshotTileAccent
      ]}
    >
      <Text style={[styles.snapshotValue, tone !== 'light' && styles.snapshotValueLight]}>{value}</Text>
      <Text style={[styles.snapshotLabel, tone !== 'light' && styles.snapshotLabelLight]}>{label}</Text>
      <Text style={[styles.snapshotHelper, tone !== 'light' && styles.snapshotHelperLight]}>{helper}</Text>
    </View>
  );
}

function StoryCard({ item, active, onPress, compact }) {
  const accent = getCategoryAccent(item.category);

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.storyCard,
        active && [styles.storyCardActive, { borderColor: accent }],
        compact && styles.storyCardCompact,
        pressed ? styles.storyCardPressed : null
      ]}
    >
      <View style={[styles.storyAccent, { backgroundColor: accent }]} />
      <View style={styles.storyHeader}>
        <View style={styles.storyBadgeRow}>
          <StatusPill label={item.category || 'general'} />
          {item.pinned ? <StatusPill label="pinned" /> : null}
          {item.archived ? <StatusPill label="archived" /> : null}
        </View>
        <Text style={styles.storyDate}>{formatAnnouncementDate(item.date)}</Text>
      </View>
      <Text style={styles.storyTitle}>{item.title}</Text>
      <Text style={styles.storyExcerpt} numberOfLines={compact ? 4 : 3}>
        {item.excerpt || item.content || 'No story preview available.'}
      </Text>
      <View style={styles.storyFooter}>
        <Text style={styles.storyMetric}>{item.views || 0} views</Text>
        <Text style={styles.storyMetric}>{item.likes || 0} likes</Text>
        <Text style={[styles.storyOpen, { color: accent }]}>Open Story {'>'}</Text>
      </View>
    </Pressable>
  );
}

export function AnnouncementsScreen({ announcementData, loading, onSearch }) {
  const { width } = useWindowDimensions();
  const [filters, setFilters] = useState({
    search: '',
    category: 'all',
    archive: 'exclude',
    importantOnly: false
  });
  const [selectedId, setSelectedId] = useState('');

  const items = announcementData.items || [];
  const categories = useMemo(() => {
    const fromApi = Array.isArray(announcementData.categories)
      ? announcementData.categories.map((item) => item.key)
      : [];
    return ['all', ...fromApi];
  }, [announcementData.categories]);

  const selectedAnnouncement = items.find((item) => item.id === selectedId) || items[0] || null;
  const pinnedCount = items.filter((item) => item.pinned || item.important).length;
  const archivedCount = items.filter((item) => item.archived).length;
  const liveCategoryCount = Math.max(categories.length - 1, 0);
  const compactFeed = width <= 410;

  const applyFilters = () => {
    onSearch(filters);
  };

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={applyFilters} tintColor={palette.secondary} />}
      showsVerticalScrollIndicator={false}
    >
      <ScreenHero
        eyebrow="Community Bulletin"
        title="Announcements and Public Notices"
        subtitle="Read resident-facing advisories, browse archived barangay updates, and keep pinned notices visible first."
        accent={palette.info}
        aside={(
          <View style={styles.heroAside}>
            <Text style={styles.heroAsideValue}>{items.length}</Text>
            <Text style={styles.heroAsideLabel}>Stories live now</Text>
            <Text style={styles.heroAsideMeta}>{pinnedCount} pinned priorities</Text>
          </View>
        )}
      />

      <SectionCard
        eyebrow="Newsroom Snapshot"
        title="Resident Bulletin Overview"
        subtitle="The feed below is tuned for everyday advisories, emergency notices, and archived barangay reference posts."
        accentColor={palette.info}
      >
        <View style={styles.snapshotGrid}>
          <SnapshotTile label="Live Feed" value={String(items.length)} helper="Published stories ready for residents" tone="primary" />
          <SnapshotTile label="Priority" value={String(pinnedCount)} helper="Pinned or important announcements" tone="accent" />
          <SnapshotTile label="Archive" value={String(archivedCount)} helper="Historical announcements kept searchable" />
          <SnapshotTile label="Categories" value={String(liveCategoryCount)} helper="Distinct news groups in the feed" />
        </View>
      </SectionCard>

      <SectionCard
        eyebrow="Search Desk"
        title="Filter the Bulletin"
        subtitle="Search by title or content, narrow by category, and switch archive mode without leaving the resident feed."
        accentColor={palette.secondary}
      >
        <FormField
          label="Search"
          value={filters.search}
          onChangeText={(value) => setFilters((current) => ({ ...current, search: value }))}
          placeholder="Search title, notice body, or event details"
        />
        <Text style={styles.helperText}>Category</Text>
        <View style={styles.chipWrap}>
          {categories.map((item) => {
            const active = filters.category === item;
            return (
              <Pressable
                key={item}
                style={[styles.choiceChip, active && styles.choiceChipActive]}
                onPress={() => setFilters((current) => ({ ...current, category: item }))}
              >
                <Text style={[styles.choiceChipText, active && styles.choiceChipTextActive]}>{item}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={styles.helperText}>Archive Mode</Text>
        <View style={styles.chipWrap}>
          {['exclude', 'all', 'only'].map((item) => {
            const active = filters.archive === item;
            return (
              <Pressable
                key={item}
                style={[styles.choiceChip, active && styles.choiceChipActive]}
                onPress={() => setFilters((current) => ({ ...current, archive: item }))}
              >
                <Text style={[styles.choiceChipText, active && styles.choiceChipTextActive]}>{item}</Text>
              </Pressable>
            );
          })}
        </View>
        <Pressable
          style={styles.toggleRow}
          onPress={() => setFilters((current) => ({ ...current, importantOnly: !current.importantOnly }))}
        >
          <View style={[styles.toggleBox, filters.importantOnly && styles.toggleBoxActive]}>
            {filters.importantOnly ? <Text style={styles.toggleCheck}>?</Text> : null}
          </View>
          <Text style={styles.toggleText}>Show only pinned emergency and high-priority notices</Text>
        </Pressable>
        <View style={styles.filterActionRow}>
          <PrimaryButton label="Apply Filters" onPress={applyFilters} style={styles.filterPrimary} />
          <PrimaryButton
            label="Reset"
            tone="ghost"
            onPress={() => {
              const reset = { search: '', category: 'all', archive: 'exclude', importantOnly: false };
              setFilters(reset);
              onSearch(reset);
            }}
            style={styles.filterSecondary}
          />
        </View>
      </SectionCard>

      {selectedAnnouncement ? (
        <SectionCard
          eyebrow="Featured Story"
          title={selectedAnnouncement.title}
          subtitle={formatAnnouncementDate(selectedAnnouncement.date)}
          accentColor={getCategoryAccent(selectedAnnouncement.category)}
        >
          <View style={styles.featuredMetaRow}>
            <StatusPill label={selectedAnnouncement.category || 'general'} />
            {selectedAnnouncement.pinned ? <StatusPill label="pinned" /> : null}
            {selectedAnnouncement.archived ? <StatusPill label="archived" /> : null}
          </View>
          <Text style={styles.featuredBody}>{selectedAnnouncement.content || selectedAnnouncement.excerpt || 'No announcement body available.'}</Text>
          <View style={styles.featuredInsightRow}>
            <View style={styles.featuredInsight}>
              <Text style={styles.featuredInsightLabel}>Reach</Text>
              <Text style={styles.featuredInsightValue}>{selectedAnnouncement.views || 0} views</Text>
            </View>
            <View style={styles.featuredInsight}>
              <Text style={styles.featuredInsightLabel}>Response</Text>
              <Text style={styles.featuredInsightValue}>{selectedAnnouncement.likes || 0} likes</Text>
            </View>
            <View style={styles.featuredInsight}>
              <Text style={styles.featuredInsightLabel}>Visibility</Text>
              <Text style={styles.featuredInsightValue}>{selectedAnnouncement.pinned ? 'Priority' : 'Standard'}</Text>
            </View>
          </View>
        </SectionCard>
      ) : null}

      <SectionCard
        eyebrow="Resident Feed"
        title="Announcement Archive"
        subtitle="Tap any story below to open the full details card above. Archived notices stay searchable for follow-up reference."
        accentColor={palette.accent}
      >
        {items.length === 0 ? <Text style={styles.emptyText}>No announcements matched your current filter. Try widening the category or archive mode.</Text> : null}
        <View style={styles.storyList}>
          {items.map((item) => (
            <StoryCard
              key={item.id}
              item={item}
              active={selectedAnnouncement ? item.id === selectedAnnouncement.id : false}
              onPress={() => setSelectedId(item.id)}
              compact={compactFeed}
            />
          ))}
        </View>
      </SectionCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 18,
    paddingBottom: 156
  },
  heroAside: {
    minWidth: 110,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center'
  },
  heroAsideValue: {
    color: '#ffffff',
    fontSize: 24,
    fontWeight: '900'
  },
  heroAsideLabel: {
    marginTop: 4,
    color: '#d5e1ed',
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'center'
  },
  heroAsideMeta: {
    marginTop: 8,
    color: 'rgba(255,255,255,0.76)',
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center'
  },
  snapshotGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12
  },
  snapshotTile: {
    width: '48%',
    minHeight: 116,
    borderRadius: 24,
    padding: 16,
    backgroundColor: palette.surfaceMuted,
    borderWidth: 1,
    borderColor: palette.border,
    shadowColor: palette.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3
  },
  snapshotTilePrimary: {
    backgroundColor: palette.primary,
    borderColor: palette.primary
  },
  snapshotTileAccent: {
    backgroundColor: palette.accentSoft,
    borderColor: '#b9e7dc'
  },
  snapshotValue: {
    color: palette.primary,
    fontSize: 28,
    fontWeight: '900'
  },
  snapshotValueLight: {
    color: '#ffffff'
  },
  snapshotLabel: {
    marginTop: 12,
    color: palette.primaryStrong,
    fontSize: 15,
    fontWeight: '900'
  },
  snapshotLabelLight: {
    color: '#ffffff'
  },
  snapshotHelper: {
    marginTop: 8,
    color: palette.textSoft,
    fontSize: 12,
    lineHeight: 18
  },
  snapshotHelperLight: {
    color: 'rgba(255,255,255,0.8)'
  },
  helperText: {
    marginBottom: 8,
    color: palette.text,
    fontWeight: '800'
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12
  },
  choiceChip: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: palette.surfaceMuted,
    borderWidth: 1,
    borderColor: palette.border
  },
  choiceChipActive: {
    backgroundColor: palette.primary,
    borderColor: palette.primary
  },
  choiceChipText: {
    color: palette.text,
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'capitalize'
  },
  choiceChipTextActive: {
    color: '#fff'
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14
  },
  toggleBox: {
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: palette.borderStrong,
    backgroundColor: palette.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10
  },
  toggleBoxActive: {
    backgroundColor: palette.secondary,
    borderColor: palette.secondary
  },
  toggleCheck: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '900'
  },
  toggleText: {
    color: palette.textSoft,
    flex: 1,
    lineHeight: 20
  },
  filterActionRow: {
    flexDirection: 'row',
    gap: 10
  },
  filterPrimary: {
    flex: 1
  },
  filterSecondary: {
    minWidth: 100
  },
  featuredMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12
  },
  featuredBody: {
    color: palette.text,
    fontSize: 15,
    lineHeight: 24
  },
  featuredInsightRow: {
    marginTop: 16,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10
  },
  featuredInsight: {
    flexGrow: 1,
    minWidth: 96,
    padding: 14,
    borderRadius: 20,
    backgroundColor: palette.surfaceMuted,
    borderWidth: 1,
    borderColor: palette.border
  },
  featuredInsightLabel: {
    color: palette.textMuted,
    fontSize: 11,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 0.7
  },
  featuredInsightValue: {
    marginTop: 7,
    color: palette.primary,
    fontSize: 15,
    fontWeight: '900'
  },
  storyList: {
    gap: 12
  },
  storyCard: {
    padding: 18,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: 'rgba(247,250,254,0.97)',
    shadowColor: palette.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
    overflow: 'hidden'
  },
  storyCardCompact: {
    padding: 16,
    borderRadius: 22
  },
  storyCardActive: {
    backgroundColor: '#ffffff',
    shadowOpacity: 0.1,
    elevation: 4
  },
  storyCardPressed: {
    transform: [{ scale: 0.992 }]
  },
  storyAccent: {
    position: 'absolute',
    left: 0,
    top: 18,
    bottom: 18,
    width: 4,
    borderRadius: 999
  },
  storyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
    alignItems: 'flex-start'
  },
  storyBadgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    flex: 1
  },
  storyDate: {
    color: palette.textMuted,
    fontSize: 12,
    fontWeight: '700'
  },
  storyTitle: {
    marginTop: 14,
    color: palette.text,
    fontWeight: '900',
    fontSize: 19,
    lineHeight: 26
  },
  storyExcerpt: {
    marginTop: 8,
    color: palette.textSoft,
    lineHeight: 22,
    fontSize: 14
  },
  storyFooter: {
    marginTop: 16,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    alignItems: 'center'
  },
  storyMetric: {
    color: palette.textMuted,
    fontSize: 12,
    fontWeight: '800'
  },
  storyOpen: {
    marginLeft: 'auto',
    fontSize: 12,
    fontWeight: '900'
  },
  emptyText: {
    color: palette.textSoft,
    lineHeight: 21
  }
});
