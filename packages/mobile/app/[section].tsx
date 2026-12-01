import { Redirect, useLocalSearchParams } from 'expo-router';
import { isMainTab, mainTabHref } from '../src/flow-tab-bar';
import { FlowScreen, isSection } from '../src/screen';

export default function SectionRoute() {
  const { section } = useLocalSearchParams<{ section: string }>();
  const requested = isSection(section) ? section : 'home';
  if (isMainTab(requested)) return <Redirect href={mainTabHref(requested)} />;
  return <FlowScreen key={requested} requested={requested} />;
}
