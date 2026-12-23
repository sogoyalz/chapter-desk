import {videoId} from './lib/video.js'

chrome.action.onClicked.addListener(tab => {
  const id = videoId(tab.url)
  chrome.tabs.create({url: chrome.runtime.getURL('desk.html') + (id ? '#' + id + '&tab=' + tab.id : '')})
})
