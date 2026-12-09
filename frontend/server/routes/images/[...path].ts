import { proxyBackendMedia } from '../../utils/mediaProxy'

export default defineEventHandler((event) => proxyBackendMedia(event))
