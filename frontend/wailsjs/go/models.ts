export namespace main {
	
	export class Track {
	    artists: string[];
	    artist: string;
	    title: string;
	    album: string;
	    path: string;
	    filename: string;
	    duration: number;
	    has_cover: boolean;
	    query: string;
	
	    static createFrom(source: any = {}) {
	        return new Track(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.artists = source["artists"];
	        this.artist = source["artist"];
	        this.title = source["title"];
	        this.album = source["album"];
	        this.path = source["path"];
	        this.filename = source["filename"];
	        this.duration = source["duration"];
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

