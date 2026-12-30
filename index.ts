import { registerRootComponent } from 'expo';
import { AppRegistry } from 'react-native';

import App from './App';
import { handleCommand } from './src/command';

AppRegistry.registerHeadlessTask('DrishtiCommand', () => handleCommand);
registerRootComponent(App);
