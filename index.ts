import { registerRootComponent } from 'expo'
import { prepareRenderer } from './src/prepareRenderer'

prepareRenderer(() => registerRootComponent(require('./App').default))
