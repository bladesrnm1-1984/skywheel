import React from 'react';
import { Linking, View, useColorScheme } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { WebView } from 'react-native-webview';
import html from './hearth-html';
import { BRIDGE_JS, handleMessage } from './bridge';

// Never change BASE_URL: the page's saved data (localStorage) belongs to this origin.
const BASE_URL = 'https://hearth.app.local/';

export default function App() {
  const dark = useColorScheme() === 'dark';
  return (
    <View style={{ flex: 1, backgroundColor: dark ? '#130f22' : '#f6f4fb' }}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <WebView
        originWhitelist={['https://hearth.app.local', 'about:']}
        source={{ html, baseUrl: BASE_URL }}
        injectedJavaScriptBeforeContentLoaded={BRIDGE_JS}
        onMessage={handleMessage}
        onShouldStartLoadWithRequest={(req) => {
          if (req.url.startsWith(BASE_URL) || req.url.startsWith('about:')) return true;
          if (/^https?:/.test(req.url)) Linking.openURL(req.url); // sources open in Safari
          return false;
        }}
        domStorageEnabled
        javaScriptEnabled
        allowFileAccess={false}
        contentInsetAdjustmentBehavior="never"
        automaticallyAdjustContentInsets={false}
        bounces={false}
        allowsBackForwardNavigationGestures={false}
        textInteractionEnabled
        style={{ flex: 1, backgroundColor: 'transparent' }}
      />
    </View>
  );
}
