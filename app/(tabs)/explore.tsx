import { VerifiedBadge } from '@/src/components/VerifiedBadge';
import { useRouter } from 'expo-router';
import { Search, X } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '@/src/components/Avatar';
import { socialService } from '@/src/services/socialService';
import { colors, spacing, typography } from '@/src/theme/tokens';
import type { Profile } from '@/src/types/database';

export default function ExploreScreen() {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      setLoading(true);
      socialService.searchProfiles(query.trim()).then((result) => { if (active) { setProfiles(result); setError(null); } }).catch((err: unknown) => { if (active) setError(err instanceof Error ? err.message : 'Não foi possível buscar perfis.'); }).finally(() => { if (active) setLoading(false); });
    }, 220);
    return () => { active = false; clearTimeout(timer); };
  }, [query]);
  return <SafeAreaView style={styles.safe} edges={['top']}><View style={styles.header}><Text style={styles.title}>Explorar</Text><View style={styles.shortcuts}><Pressable onPress={() => router.push('/radar' as never)}><Text style={styles.shortcutText}>Radar</Text></Pressable><Pressable onPress={() => router.push('/communities' as never)}><Text style={styles.shortcutText}>Grupos</Text></Pressable></View></View>
    <View style={styles.search}><Search size={19} color={colors.textSecondary} /><TextInput value={query} onChangeText={setQuery} placeholder="Buscar pessoas" placeholderTextColor={colors.textMuted} style={styles.input} autoCapitalize="none" /><Pressable onPress={() => setQuery('')} hitSlop={8}>{query ? <X size={18} color={colors.textSecondary} /> : null}</Pressable></View>
    {loading ? <ActivityIndicator color={colors.accent} style={styles.loading} /> : error ? <Text style={styles.message}>{error}</Text> : <FlatList data={profiles} keyExtractor={item=>item.id} contentContainerStyle={styles.list} renderItem={({item})=><Pressable style={styles.row} onPress={()=>router.push(`/user/${item.id}` as never)}><Avatar uri={item.avatar_url} name={item.display_name} size={48}/><View style={styles.copy}><Text style={styles.name}>{item.display_name}</Text><View style={{flexDirection:'row',alignItems:'center',gap:5}}><Text style={styles.username}>@{item.username} · {item.followers_count} seguidores</Text>{item.is_verified ? <VerifiedBadge size={14} /> : null}</View></View></Pressable>} ListEmptyComponent={<Text style={styles.message}>Nenhum perfil encontrado.</Text>} />}
  </SafeAreaView>;
}
const styles=StyleSheet.create({safe:{flex:1,backgroundColor:colors.background},header:{height:56,paddingHorizontal:spacing.lg,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},shortcuts:{flexDirection:'row',alignItems:'center',gap:spacing.md},shortcutText:{color:colors.accent,fontSize:typography.fontSize.sm,fontWeight:typography.fontWeight.semibold},title:{color:colors.textPrimary,fontSize:typography.fontSize.xl,fontWeight:typography.fontWeight.bold},search:{height:44,marginHorizontal:spacing.lg,marginBottom:spacing.md,borderRadius:8,backgroundColor:'#17171D',flexDirection:'row',alignItems:'center',gap:spacing.sm,paddingHorizontal:spacing.md},input:{flex:1,color:colors.textPrimary,fontSize:typography.fontSize.md},list:{paddingHorizontal:spacing.lg},row:{flexDirection:'row',alignItems:'center',gap:spacing.md,paddingVertical:spacing.md},copy:{gap:3},name:{color:colors.textPrimary,fontSize:typography.fontSize.md,fontWeight:typography.fontWeight.semibold},username:{color:colors.textSecondary,fontSize:typography.fontSize.sm},loading:{marginTop:spacing.xl},message:{color:colors.textSecondary,textAlign:'center',marginTop:spacing.xl}});
