// App entry: the background tasks first (Android may start JS just to run a routine, or to read
// the prompts in after an update), then the app.
import './src/engine/routines-task';
import './src/engine/warm-task';
import 'expo-router/entry';
