import { KeyboardAvoidingView } from 'react-native';
import { FlowScreen } from '../../src/screen';

export default function HistoryRoute() {
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <FlowScreen requested="history" />
    </KeyboardAvoidingView>
  );
}
