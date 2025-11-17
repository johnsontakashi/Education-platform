import React, { useState, useRef, useEffect } from 'react';
import ReactPlayer from 'react-player';
import styled from 'styled-components';
import { FaPlay, FaPause, FaVolumeUp, FaVolumeMute, FaExpand, FaCog } from 'react-icons/fa';

const PlayerContainer = styled.div`
  position: relative;
  background: #000;
  border-radius: 8px;
  overflow: hidden;
`;

const PlayerWrapper = styled.div`
  position: relative;
  width: 100%;
  height: 0;
  padding-bottom: 56.25%; /* 16:9 aspect ratio */
`;

const StyledPlayer = styled(ReactPlayer)`
  position: absolute;
  top: 0;
  left: 0;
`;

const Controls = styled.div`
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  background: linear-gradient(transparent, rgba(0, 0, 0, 0.8));
  padding: 20px;
  opacity: ${props => props.visible ? 1 : 0};
  transition: opacity 0.3s ease;
`;

const ProgressBar = styled.div`
  width: 100%;
  height: 4px;
  background: rgba(255, 255, 255, 0.3);
  border-radius: 2px;
  margin-bottom: 10px;
  cursor: pointer;
`;

const Progress = styled.div`
  height: 100%;
  background: ${props => props.theme.primary};
  border-radius: 2px;
  width: ${props => props.progress}%;
  transition: width 0.1s linear;
`;

const ControlsBottom = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: white;
`;

const ControlsLeft = styled.div`
  display: flex;
  align-items: center;
  gap: 15px;
`;

const ControlsRight = styled.div`
  display: flex;
  align-items: center;
  gap: 15px;
`;

const PlayButton = styled.button`
  background: none;
  border: none;
  color: white;
  font-size: 20px;
  cursor: pointer;
  padding: 5px;
  
  &:hover {
    color: ${props => props.theme.primary};
  }
`;

const VolumeButton = styled.button`
  background: none;
  border: none;
  color: white;
  font-size: 16px;
  cursor: pointer;
  padding: 5px;
  
  &:hover {
    color: ${props => props.theme.primary};
  }
`;

const TimeDisplay = styled.span`
  font-size: 14px;
  font-family: monospace;
`;

const QualitySelector = styled.select`
  background: rgba(0, 0, 0, 0.7);
  border: 1px solid rgba(255, 255, 255, 0.3);
  color: white;
  padding: 5px;
  border-radius: 4px;
  font-size: 12px;
`;

const VideoPlayer = ({
  url,
  title,
  onProgress,
  onDuration,
  onEnded,
  autoplay = false,
  startTime = 0,
  quality = 'auto'
}) => {
  const [playing, setPlaying] = useState(autoplay);
  const [played, setPlayed] = useState(0);
  const [loaded, setLoaded] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [seeking, setSeeking] = useState(false);

  const playerRef = useRef(null);
  const containerRef = useRef(null);
  const hideControlsTimeoutRef = useRef(null);

  useEffect(() => {
    if (startTime > 0 && playerRef.current) {
      playerRef.current.seekTo(startTime, 'seconds');
    }
  }, [startTime]);

  const formatTime = (seconds) => {
    const date = new Date(seconds * 1000);
    const hh = date.getUTCHours();
    const mm = date.getUTCMinutes();
    const ss = date.getUTCSeconds().toString().padStart(2, '0');
    
    if (hh) {
      return `${hh}:${mm.toString().padStart(2, '0')}:${ss}`;
    }
    return `${mm}:${ss}`;
  };

  const handlePlayPause = () => {
    setPlaying(!playing);
  };

  const handleProgress = (state) => {
    if (!seeking) {
      setPlayed(state.played);
      setLoaded(state.loaded);
      onProgress && onProgress(state);
    }
  };

  const handleDuration = (duration) => {
    setDuration(duration);
    onDuration && onDuration(duration);
  };

  const handleSeekMouseDown = () => {
    setSeeking(true);
  };

  const handleSeekChange = (e) => {
    const rect = e.target.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const progress = clickX / rect.width;
    setPlayed(progress);
  };

  const handleSeekMouseUp = (e) => {
    setSeeking(false);
    const rect = e.target.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const progress = clickX / rect.width;
    playerRef.current.seekTo(progress);
  };

  const handleVolumeToggle = () => {
    setMuted(!muted);
  };

  const handleFullscreen = () => {
    if (containerRef.current.requestFullscreen) {
      containerRef.current.requestFullscreen();
    } else if (containerRef.current.webkitRequestFullscreen) {
      containerRef.current.webkitRequestFullscreen();
    } else if (containerRef.current.mozRequestFullScreen) {
      containerRef.current.mozRequestFullScreen();
    }
  };

  const showControls = () => {
    setControlsVisible(true);
    clearTimeout(hideControlsTimeoutRef.current);
    hideControlsTimeoutRef.current = setTimeout(() => {
      if (playing) {
        setControlsVisible(false);
      }
    }, 3000);
  };

  const hideControls = () => {
    if (!playing) return;
    clearTimeout(hideControlsTimeoutRef.current);
    hideControlsTimeoutRef.current = setTimeout(() => {
      setControlsVisible(false);
    }, 3000);
  };

  return (
    <PlayerContainer
      ref={containerRef}
      onMouseEnter={showControls}
      onMouseMove={showControls}
      onMouseLeave={hideControls}
    >
      <PlayerWrapper>
        <StyledPlayer
          ref={playerRef}
          url={url}
          playing={playing}
          volume={muted ? 0 : volume}
          onProgress={handleProgress}
          onDuration={handleDuration}
          onEnded={() => {
            setPlaying(false);
            onEnded && onEnded();
          }}
          width="100%"
          height="100%"
          config={{
            youtube: {
              playerVars: {
                showinfo: 0,
                controls: 0,
                modestbranding: 1,
                rel: 0
              }
            },
            vimeo: {
              playerOptions: {
                byline: false,
                portrait: false,
                title: false
              }
            }
          }}
        />
      </PlayerWrapper>
      
      <Controls visible={controlsVisible}>
        <ProgressBar
          onMouseDown={handleSeekMouseDown}
          onMouseMove={seeking ? handleSeekChange : undefined}
          onMouseUp={handleSeekMouseUp}
          onClick={handleSeekMouseUp}
        >
          <Progress progress={played * 100} />
        </ProgressBar>
        
        <ControlsBottom>
          <ControlsLeft>
            <PlayButton onClick={handlePlayPause}>
              {playing ? <FaPause /> : <FaPlay />}
            </PlayButton>
            
            <VolumeButton onClick={handleVolumeToggle}>
              {muted || volume === 0 ? <FaVolumeMute /> : <FaVolumeUp />}
            </VolumeButton>
            
            <TimeDisplay>
              {formatTime(duration * played)} / {formatTime(duration)}
            </TimeDisplay>
          </ControlsLeft>
          
          <ControlsRight>
            <QualitySelector value={quality} onChange={() => {}}>
              <option value="auto">Auto</option>
              <option value="1080p">1080p</option>
              <option value="720p">720p</option>
              <option value="480p">480p</option>
              <option value="360p">360p</option>
            </QualitySelector>
            
            <PlayButton onClick={handleFullscreen}>
              <FaExpand />
            </PlayButton>
          </ControlsRight>
        </ControlsBottom>
      </Controls>
    </PlayerContainer>
  );
};

export default VideoPlayer;