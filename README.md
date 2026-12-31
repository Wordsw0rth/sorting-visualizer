# Sorting visualizer

Watch and hear fifteen sorting algorithms put numbers in order.

**[Open it](https://wordsw0rth.github.io/sorting-visualizer/)**

![Quick sort and merge sort racing on the same list](race.gif)

Numbers are grey until they reach the place where they will stay, and then they get the algorithm's colour. The ones it is working on glow, and each touch makes a soft note: low for a small number, high for a large one.

I was inspired by Timo Bingmann's video [15 Sorting Algorithms in 6 Minutes](https://www.youtube.com/watch?v=kPRA0W1kECg). The code, the look and the sound here are new.

## Explain mode

![Quick sort in explain mode: eight numbered bars, the pseudocode with one line lit up, and a list of the steps](explain.jpg)

For anyone learning how these work. **Explain** takes a short list and goes slowly. Each step gets a plain sentence with the actual numbers, such as "44 is smaller than 81, so it has to move back", and the line of pseudocode it belongs to lights up. The part of the list that isn't being looked at is darker.

- **Step** and the arrow keys go forwards and back one step at a time.
- **All steps** opens a list of every step with its explanation. Click one to go there.
- It works for all fifteen algorithms, in every picture and in a race.

The pieces are smaller here than otherwise, so that a short list shows every part of an algorithm: Introsort leaves pieces of four to insertion sort instead of 16, Timsort's stretches are shorter, and the radix sorts use ordinary base 10. Introsort's fallback to heap sort is the one line that never gets its turn with so few numbers.

## Three pictures of the same sort

![Heap sort as bars, spiral and threads](looks.jpg)

- **Bars:** every number is a bar, as in the video.
- **Spiral:** the bars go round in a circle, and wind up into a shell.
- **Threads:** the path of every number through the whole sort, with time from left to right. Clearest with 64 numbers or fewer.

You can switch in the middle of a sort.

## What you can do

- **Start when you like:** nothing runs until you press Start or Play. On a first visit a small window says what the page is. The browser remembers when you have closed it, and **Info** opens it again.
- **Auto-run** is off at first: a new algorithm, list, number or mode then waits for Play. Switch it on, and the sort starts, and starts anew after every change. Switching it off lets a running sort go on. Your browser remembers which one you chose.
- **The menus step aside** while a sort plays and you don't touch anything. Move the mouse or tap once, and they are back.
- **Pick the starting list:** Random, Nearly sorted, Reversed, Few values, or the **Best case** and **Worst case** for the chosen algorithm. **New list** gives another one of the same kind.
- **Race** runs two algorithms side by side at the same number of steps per second. With best and worst case, each side gets its own list.
- **Play all** goes through all fifteen, one after the other.
- **Step** takes one step per press. Hold it to keep going, or use the left and right arrow keys, which also step back.
- **Speed** goes from 1/16 to 8 times. A click on the number beside it goes back to normal.
- The long bar goes back and forth through the sort. With **Auto-run** on, it plays on from where you let go, and otherwise it waits there. A click on the picture, or the space key, plays and pauses, whatever you clicked last.
- **Copy link** keeps the algorithms, the list, how many numbers there are, the picture and explain mode.
- The small *i* says in a few words how an algorithm works, what it is good for, and why its best or worst case is what it is.

## The algorithms and their worst cases

| Algorithm | Time | How the worst case is made |
| --- | --- | --- |
| Selection sort | n² | Rotated by one, so every round has to swap |
| Insertion sort | n² | Reversed |
| Quick sort | n log n, n² at worst | An opponent that decides each number as late and as badly as it can |
| Merge sort | n log n | Merge sort run backwards |
| Heap sort | n log n | Heap sort run backwards |
| Radix sort (LSD) | n × digits | There is none: the same steps for every list |
| Radix sort (MSD) | n × digits | There is none here either |
| Introsort | n log n | The same opponent, which forces it to fall back on heap sort |
| Timsort | n log n | No stretch in order, and merges that never end early |
| Shell sort | depends on the gaps | Nobody knows the true one, so a search looks for a slow list |
| Bubble sort | n² | Reversed |
| Cocktail shaker sort | n² | Reversed |
| Gnome sort | n² | Reversed |
| Bitonic sort | n log² n | The comparisons are always the same, so a search looks for a list with many swaps |
| Bogosort | n × n! on average | Any list that isn't sorted |

The opponent is the one from M. D. McIlroy, *A Killer Adversary for Quicksort* (1999). With 64 numbers or fewer, a short search also tries to make the list worse. Apart from the simple cases, "worst" means very slow, not proven to be the slowest.

The video plays `std::stable_sort` where this has Timsort. Both merge stretches that insertion sort made. This Timsort leaves out galloping, a shortcut in the real one. Radix sorts use base 4. Shell sort uses the gaps 1, 4, 10, 23, 57, 132, 301 and 701.

## The numbers

- **comparisons:** how often the algorithm asked which of two numbers is larger
- **reads and writes:** how often it read or wrote a number in the list. A swap is two of each. Room outside the list isn't counted here.
- **in place:** numbers that will not change any more

**Performance** holds the rest. Hover over it for a look, or click to keep it open.

- **takes:** how long one sort of this list really takes, in this code and on the computer that has the page open. It sorts the list many times without the pictures and the log, and shows the best average of three rounds. The film is far slower, and its speed says nothing about the real one.
- **extra memory:** how many numbers it keeps outside the list right now, and the most it ever needs for this list. Merge sort and the radix sorts need room for the whole list once more, heap sort for nothing. A single number in hand and a few counters aren't counted. The real Timsort copies only the shorter of two stretches, so it needs half of what this one does at most.
- **recursion:** how many calls of itself are open at the same time, at most. Quick sort's worst case goes very deep, and Introsort stops that.

On its own, Bogosort gets five numbers, or four in explain mode. If it isn't done after 3,000 steps, or in a race some time after the other one finished, it gives up.

## How it works

Plain JavaScript and WebGL 2. No libraries, no framework, no build step. A sort runs to the end first and logs every step. The page then plays that log, which is why pausing and scrubbing are instant.

| File | What is in it |
| --- | --- |
| `sorts.js` | The algorithms, their pseudocode and sentences, and the log |
| `lists.js` | The starting lists, with the best and worst cases |
| `looks.js` | The three pictures: where each number goes |
| `picture.js` | The WebGL drawing |
| `sound.js` | The notes |
| `app.js` | Controls, clock and links |
| `tools/` | Checks the algorithms, tests the page, takes pictures and films |

Run it locally with any web server, for example `npx serve`. `npm run check` sorts thousands of lists with every algorithm and checks the result, the log and counts known from textbooks. It also reads every sentence of explain mode and checks that what it says about the numbers is true. `tools/thumbnail.mjs` makes the picture for links from the page itself, in the middle of a heap sort. `tools/hands.mjs` clicks through the page in a real browser (needs `npm i --no-save puppeteer-core`).

After changing the code, run `node tools/stamp.mjs` before pushing, so that visitors get the new version instead of an old copy. The page also checks for a newer version when it opens, and loads it by itself (`tools/fresh.mjs` tests that).
