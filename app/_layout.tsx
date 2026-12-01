import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Colors } from '@/constants/colors';
import { useBookStore } from '@/store/bookStore';
import { useGoalStore } from '@/store/goalStore';
import { UpdatePrompt } from '@/components/common/UpdatePrompt';

export default function RootLayout() {
  const init = useBookStore((s) => s.init);
  const refreshGoals = useGoalStore((s) => s.refresh);

  useEffect(() => {
    // DB 테이블 생성이 끝난 뒤에 목표를 읽는다
    init().then(refreshGoals).catch(console.error);
  }, [init, refreshGoals]);

  return (
    <SafeAreaProvider>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <StatusBar style="dark" />
        <Stack
          screenOptions={{
            headerShown: false,
            headerTintColor: Colors.primary,
            headerTitleStyle: { fontSize: 17, fontWeight: '600' },
            headerStyle: { backgroundColor: Colors.background },
            headerShadowVisible: false,
            contentStyle: { backgroundColor: Colors.background },
          }}
        >
          <Stack.Screen name="(tabs)" />
          <Stack.Screen
            name="book-form"
            options={{
              presentation: 'modal',
              headerShown: true,
              title: '기록',
            }}
          />
          <Stack.Screen
            name="book-detail"
            options={{
              headerShown: true,
              title: '책 상세',
              headerBackTitle: '뒤로',
            }}
          />
          <Stack.Screen
            name="image-search"
            options={{ presentation: 'modal', headerShown: false }}
          />
          <Stack.Screen
            name="wishlist-detail"
            options={{
              headerShown: true,
              title: '읽고 싶은 책',
              headerBackTitle: '뒤로',
            }}
          />
          <Stack.Screen
            name="wishlist-form"
            options={{
              presentation: 'modal',
              headerShown: true,
              title: '읽고 싶은 책',
            }}
          />
          <Stack.Screen
            name="year-recap"
            options={{
              headerShown: true,
              title: '연간 결산',
              headerBackTitle: '뒤로',
            }}
          />
          <Stack.Screen
            name="backup"
            options={{
              headerShown: true,
              title: '백업 / 복원',
              headerBackTitle: '뒤로',
            }}
          />
        </Stack>
        <UpdatePrompt />
      </GestureHandlerRootView>
    </SafeAreaProvider>
  );
}
