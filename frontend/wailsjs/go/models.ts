export namespace main {
	
	export class ArtworkDataPayload {
	    base64: string;
	    mimeType: string;
	
	    static createFrom(source: any = {}) {
	        return new ArtworkDataPayload(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.base64 = source["base64"];
	        this.mimeType = source["mimeType"];
	    }
	}
	export class AudioTechInfo {
	    Duration: number;
	    SampleRate: number;
	    Bitrate: number;
	    Format: string;
	
	    static createFrom(source: any = {}) {
	        return new AudioTechInfo(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.Duration = source["Duration"];
	        this.SampleRate = source["SampleRate"];
	        this.Bitrate = source["Bitrate"];
	        this.Format = source["Format"];
	    }
	}
	export class CacheStats {
	    stream_cache_bytes: number;
	    stream_cache_count: number;
	    transcode_cache_bytes: number;
	    cache_dir: string;
	    limit_mb: number;
	
	    static createFrom(source: any = {}) {
	        return new CacheStats(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.stream_cache_bytes = source["stream_cache_bytes"];
	        this.stream_cache_count = source["stream_cache_count"];
	        this.transcode_cache_bytes = source["transcode_cache_bytes"];
	        this.cache_dir = source["cache_dir"];
	        this.limit_mb = source["limit_mb"];
	    }
	}
	export class DeviceCapabilities {
	    os: string;
	    arch: string;
	    num_cpu: number;
	    ffmpeg_available: boolean;
	    ffprobe_available: boolean;
	    ffmpeg_version: string;
	    media_server_port: number;
	    cache_stats: CacheStats;
	    native_formats: string[];
	    transcode_formats: string[];
	
	    static createFrom(source: any = {}) {
	        return new DeviceCapabilities(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.os = source["os"];
	        this.arch = source["arch"];
	        this.num_cpu = source["num_cpu"];
	        this.ffmpeg_available = source["ffmpeg_available"];
	        this.ffprobe_available = source["ffprobe_available"];
	        this.ffmpeg_version = source["ffmpeg_version"];
	        this.media_server_port = source["media_server_port"];
	        this.cache_stats = this.convertValues(source["cache_stats"], CacheStats);
	        this.native_formats = source["native_formats"];
	        this.transcode_formats = source["transcode_formats"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class DownloadTrackRequest {
	    url: string;
	    spotifyId: string;
	    title: string;
	    artist: string;
	    album: string;
	    albumArtist: string;
	    genre: string;
	    releaseDate: string;
	    trackNumber: number;
	    artworkUrl: string;
	    targetDir: string;
	
	    static createFrom(source: any = {}) {
	        return new DownloadTrackRequest(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.url = source["url"];
	        this.spotifyId = source["spotifyId"];
	        this.title = source["title"];
	        this.artist = source["artist"];
	        this.album = source["album"];
	        this.albumArtist = source["albumArtist"];
	        this.genre = source["genre"];
	        this.releaseDate = source["releaseDate"];
	        this.trackNumber = source["trackNumber"];
	        this.artworkUrl = source["artworkUrl"];
	        this.targetDir = source["targetDir"];
	    }
	}
	export class DownloadTrackResult {
	    path: string;
	    raw_path: string;
	    file_size: number;
	
	    static createFrom(source: any = {}) {
	        return new DownloadTrackResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.path = source["path"];
	        this.raw_path = source["raw_path"];
	        this.file_size = source["file_size"];
	    }
	}
	export class FolderEntry {
	    name: string;
	    path: string;
	    track_count: number;
	
	    static createFrom(source: any = {}) {
	        return new FolderEntry(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.path = source["path"];
	        this.track_count = source["track_count"];
	    }
	}
	export class HttpRequestPayload {
	    method: string;
	    url: string;
	    headers: Record<string, string>;
	    body: string;
	
	    static createFrom(source: any = {}) {
	        return new HttpRequestPayload(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.method = source["method"];
	        this.url = source["url"];
	        this.headers = source["headers"];
	        this.body = source["body"];
	    }
	}
	export class HttpResponsePayload {
	    status: number;
	    ok: boolean;
	    body: string;
	    headers: Record<string, string>;
	    error: string;
	
	    static createFrom(source: any = {}) {
	        return new HttpResponsePayload(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.status = source["status"];
	        this.ok = source["ok"];
	        this.body = source["body"];
	        this.headers = source["headers"];
	        this.error = source["error"];
	    }
	}
	export class MetadataUpdateRequest {
	    path: string;
	    title: string;
	    artist: string;
	    album: string;
	    albumArtist: string;
	    composer: string;
	    genre: string;
	    year: number;
	    trackNumber: number;
	    discNumber: number;
	    lyrics: string;
	    replayGainTrack: string;
	    replayGainAlbum: string;
	    coverBase64: string;
	    coverMime: string;
	    removeCover: boolean;
	
	    static createFrom(source: any = {}) {
	        return new MetadataUpdateRequest(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.path = source["path"];
	        this.title = source["title"];
	        this.artist = source["artist"];
	        this.album = source["album"];
	        this.albumArtist = source["albumArtist"];
	        this.composer = source["composer"];
	        this.genre = source["genre"];
	        this.year = source["year"];
	        this.trackNumber = source["trackNumber"];
	        this.discNumber = source["discNumber"];
	        this.lyrics = source["lyrics"];
	        this.replayGainTrack = source["replayGainTrack"];
	        this.replayGainAlbum = source["replayGainAlbum"];
	        this.coverBase64 = source["coverBase64"];
	        this.coverMime = source["coverMime"];
	        this.removeCover = source["removeCover"];
	    }
	}
	export class NowPlayingSystemState {
	    title: string;
	    artist: string;
	    album: string;
	    artUrl: string;
	    trackId: string;
	    durationMs: number;
	    positionMs: number;
	    isPlaying: boolean;
	    rate: number;
	    canGoNext: boolean;
	    canGoPrev: boolean;
	
	    static createFrom(source: any = {}) {
	        return new NowPlayingSystemState(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.title = source["title"];
	        this.artist = source["artist"];
	        this.album = source["album"];
	        this.artUrl = source["artUrl"];
	        this.trackId = source["trackId"];
	        this.durationMs = source["durationMs"];
	        this.positionMs = source["positionMs"];
	        this.isPlaying = source["isPlaying"];
	        this.rate = source["rate"];
	        this.canGoNext = source["canGoNext"];
	        this.canGoPrev = source["canGoPrev"];
	    }
	}
	export class PxplModuleInfo {
	    checksum: string;
	    entryCount: number;
	    sizeBytes: number;
	
	    static createFrom(source: any = {}) {
	        return new PxplModuleInfo(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.checksum = source["checksum"];
	        this.entryCount = source["entryCount"];
	        this.sizeBytes = source["sizeBytes"];
	    }
	}
	export class PxplDeviceInfo {
	    manufacturer: string;
	    model: string;
	    androidVersion: number;
	
	    static createFrom(source: any = {}) {
	        return new PxplDeviceInfo(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.manufacturer = source["manufacturer"];
	        this.model = source["model"];
	        this.androidVersion = source["androidVersion"];
	    }
	}
	export class PxplManifest {
	    schemaVersion: number;
	    appVersion: string;
	    appVersionCode: number;
	    createdAt: number;
	    deviceInfo: PxplDeviceInfo;
	    modules: Record<string, PxplModuleInfo>;
	
	    static createFrom(source: any = {}) {
	        return new PxplManifest(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.schemaVersion = source["schemaVersion"];
	        this.appVersion = source["appVersion"];
	        this.appVersionCode = source["appVersionCode"];
	        this.createdAt = source["createdAt"];
	        this.deviceInfo = this.convertValues(source["deviceInfo"], PxplDeviceInfo);
	        this.modules = this.convertValues(source["modules"], PxplModuleInfo, true);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class PxplBackupData {
	    format: string;
	    manifest: PxplManifest;
	    modules: Record<string, string>;
	
	    static createFrom(source: any = {}) {
	        return new PxplBackupData(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.format = source["format"];
	        this.manifest = this.convertValues(source["manifest"], PxplManifest);
	        this.modules = source["modules"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	
	
	export class SidecarLyricsResult {
	    found: boolean;
	    content: string;
	    format: string;
	    path: string;
	
	    static createFrom(source: any = {}) {
	        return new SidecarLyricsResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.found = source["found"];
	        this.content = source["content"];
	        this.format = source["format"];
	        this.path = source["path"];
	    }
	}
	export class Track {
	    artists: string[];
	    artist: string;
	    raw_artist: string;
	    title: string;
	    raw_title: string;
	    album: string;
	    album_artist: string;
	    composer: string;
	    genre: string;
	    year: number;
	    track_number: number;
	    disc_number: number;
	    lyrics: string;
	    replay_gain_track: string;
	    replay_gain_album: string;
	    path: string;
	    raw_path: string;
	    folder_path: string;
	    filename: string;
	    duration: number;
	    bitrate: number;
	    sample_rate: number;
	    format: string;
	    file_size: number;
	    modified_at: number;
	    has_cover: boolean;
	    query: string;
	
	    static createFrom(source: any = {}) {
	        return new Track(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.artists = source["artists"];
	        this.artist = source["artist"];
	        this.raw_artist = source["raw_artist"];
	        this.title = source["title"];
	        this.raw_title = source["raw_title"];
	        this.album = source["album"];
	        this.album_artist = source["album_artist"];
	        this.composer = source["composer"];
	        this.genre = source["genre"];
	        this.year = source["year"];
	        this.track_number = source["track_number"];
	        this.disc_number = source["disc_number"];
	        this.lyrics = source["lyrics"];
	        this.replay_gain_track = source["replay_gain_track"];
	        this.replay_gain_album = source["replay_gain_album"];
	        this.path = source["path"];
	        this.raw_path = source["raw_path"];
	        this.folder_path = source["folder_path"];
	        this.filename = source["filename"];
	        this.duration = source["duration"];
	        this.bitrate = source["bitrate"];
	        this.sample_rate = source["sample_rate"];
	        this.format = source["format"];
	        this.file_size = source["file_size"];
	        this.modified_at = source["modified_at"];
	        this.has_cover = source["has_cover"];
	        this.query = source["query"];
	    }
	}
	export class TrackBuffer {
	    buffer: number[];
	    contentType: string;
	    fileName: string;
	
	    static createFrom(source: any = {}) {
	        return new TrackBuffer(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.buffer = source["buffer"];
	        this.contentType = source["contentType"];
	        this.fileName = source["fileName"];
	    }
	}

}

