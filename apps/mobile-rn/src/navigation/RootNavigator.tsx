import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';
import { useAuth } from '../auth/AuthContext';
import { OfflineProvider, useSyncState } from '../offline/OfflineContext';
import DashboardScreen from '../screens/DashboardScreen';
import LoginScreen from '../screens/LoginScreen';
import MapScreen from '../screens/MapScreen';
import TaskDetailScreen from '../screens/TaskDetailScreen';
import TaskListScreen from '../screens/TaskListScreen';
import { colors } from '../theme';
import type { RootStackParamList } from './types';

// Native stack = real platform navigation (Fragments on Android, UINavigationController on iOS) via react-native-screens.
const Stack = createNativeStackNavigator<RootStackParamList>();

/**
 * Protected screens, the React Navigation way: render a different screen set per auth state.
 * Signed out, only Login exists, so a signed-out user can't navigate to Dashboard at all.
 * Same idea as the Ionic app's route tree; no navigate() on login/logout.
 */
export function RootNavigator() {
  const { status } = useAuth();

  if (status === 'restoring') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  const navigator = (
    <Stack.Navigator>
      {status === 'signedIn' ? (
        <>
          <Stack.Screen
            name="Dashboard"
            component={DashboardScreen}
            options={{
              title: 'Dashboard',
              headerRight: () => <SignOutButton />,
            }}
          />
          <Stack.Screen name="Tasks" component={TaskListScreen} />
          <Stack.Screen name="Map" component={MapScreen} />
          <Stack.Screen
            name="TaskDetail"
            component={TaskDetailScreen}
            options={({ route }) => ({ title: route.params.title ?? 'Task' })}
          />
        </>
      ) : (
        <Stack.Screen name="Login" component={LoginScreen} options={{ title: 'FieldOps' }} />
      )}
    </Stack.Navigator>
  );
  return status === 'signedIn' ? <OfflineProvider>{navigator}</OfflineProvider> : navigator;
}

function SignOutButton() {
  const { signOut } = useAuth();
  const { items } = useSyncState();

  function handlePress() {
    if (items.length === 0) return void signOut();
    Alert.alert(
      'Changes not sent yet',
      `${items.length} waiting on this phone. They stay here and are sent after you sign in again.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign out', onPress: () => void signOut() },
      ],
    );
  }

  return (
    <Pressable onPress={handlePress} hitSlop={12}>
      <Text style={{ color: colors.primary, fontWeight: '600' }}>Sign out</Text>
    </Pressable>
  );
}
